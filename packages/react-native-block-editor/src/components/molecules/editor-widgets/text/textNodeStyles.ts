/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Wire text-node styles and inherited inline formatting.
 */
import { isNumber, isString, minBy } from 'es-toolkit';
import type { TextStyle } from 'react-native';

import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";

import {
  DEFAULT_PARAGRAPH_TEXT_STYLE,
  EDITOR_BODY_FONT_SIZE,
  FORMAT_FLAGS,
  getEditorParagraphLineHeight,
} from '../../editor/constants';
import { getEditorNativeTextStyle } from '../../editor/core/text/text-styles';
import {
  DEFAULT_EDITOR_TEXT_STYLE,
  TEXT_FONT_OPTIONS,
  TEXT_SIZE_PRESETS,
} from '../../editor/edit/constants';
import type {
  EditorTextAlign,
  EditorTextFontFamily,
  EditorTextSize,
  EditorTextStyle,
} from '../../editor/edit/types';
import type { RichTextNode } from '../../editor/types';
import {
  getLineHeight,
  mergeTextStyles,
  parseCssTextStyle,
  resolveFormatStyle,
} from '../../editor/utils/textStyles';

export function resolveEmptyParagraphTypographyOverride(
  node: RichTextNode,
  editorStyle: EditorTextStyle,
) {
  // Formatting changes update the editor model before the wire node is rebuilt.
  const decoded = inferTextStyleFromNode(node);
  if (
    editorStyle.fontSize === decoded.fontSize &&
    editorStyle.lineHeight === decoded.lineHeight
  ) {
    return undefined;
  }
  const native = getEditorNativeTextStyle(editorStyle);
  return { fontSize: native.fontSize, lineHeight: getLineHeight(native) };
}

export function getParagraphLineLayout(fontSize?: number, lineHeight?: number) {
  const resolvedLineHeight = getEditorParagraphLineHeight(fontSize, lineHeight);
  return {
    lineHeight: resolvedLineHeight,
    // The iOS native input rounds its measured line box up to a whole point.
    minHeight: Math.ceil(resolvedLineHeight),
  };
}

export function resolveParagraphTypography(
  node: RichTextNode,
  inheritedStyle?: TextStyle,
) {
  const inheritedFontSize = inheritedStyle?.fontSize ?? EDITOR_BODY_FONT_SIZE;
  const firstText = findFirstTextNode(node);
  const declarations = [
    node.style,
    node.textStyle,
    firstText?.style,
    firstText?.textStyle,
  ];
  const css = parseCssTextStyle(...declarations);
  if (
    css.fontSize === undefined &&
    css.lineHeight === undefined &&
    inheritedStyle?.fontSize === undefined &&
    inheritedStyle?.lineHeight === undefined
  ) {
    return undefined;
  }
  const fontSize = css.fontSize ?? inheritedFontSize;
  const explicitLineHeight =
    css.lineHeight !== undefined && css.fontSize === undefined
      ? parseCssTextStyle(`font-size: ${fontSize}px`, ...declarations)
          .lineHeight
      : css.lineHeight;
  const lineHeight =
    explicitLineHeight ??
    inheritedStyle?.lineHeight ??
    (fontSize === EDITOR_BODY_FONT_SIZE
      ? undefined
      : getEditorParagraphLineHeight(fontSize));
  return { fontSize, lineHeight };
}

function hasFormat(node: RichTextNode, flag: number) {
  const value = node.format ?? node.textFormat;
  const format = Number(value);
  return Number.isFinite(format) && (format & flag) !== 0;
}

/**
 * 从多个 style 来源里**严格**提取 text-align：只有显式声明 `left|center|right`
 * 才返回对应值，否则返回 null。
 *
 * 与历史行为（旧 `parseTextAlign`）的区别：旧实现未命中时强制回退 `'left'`，
 * 这会让多源 fallback 链无法区分「显式 left」与「缺失 align」—— 前者应视为
 * 已声明（不再降级到下一个 source），后者才是 fallback。本函数返回 null 让
 * fallback 链可以区分。
 */
function tryParseTextAlign(style?: string | null): EditorTextAlign | null {
  if (!style) {
    return null;
  }

  const match = style.match(/text-align\s*:\s*(left|center|right)/i);
  const value = match?.[1]?.toLowerCase();

  if (value === 'left' || value === 'center' || value === 'right') {
    return value;
  }

  return null;
}

/**
 * 多源 align fallback：依次尝试 resolvedCssAlign（mergeTextStyles 解析出的
 * textAlign）→ outer node.style → inner paragraph.style，第一个**显式声明**
 * align 的来源胜出；全部缺失才回落到默认 `'left'`。
 *
 * 设计要点：
 * - 顺序的优先级**与现有行为对齐**：当 outer node 显式有 text-align（普通段、
 *   heading 段、外层 katana-paragraph）→ outer 胜出，**忽略** inner paragraph。
 * - 只有 outer 没声明 align（quote/listitem 这种 wrapper，对齐写在 inner
 *   katana-paragraph）才 fallback 到 inner paragraph.style。
 * - 「显式 left」不会被「未命中」误判 —— tryParseTextAlign 区分两者，避免
 *   「outer.style 没 align + inner.style=center」被错误回退为 left。
 */
function pickAlignFromSources(
  sources: ReadonlyArray<string | TextStyle['textAlign'] | null | undefined>,
) {
  for (const source of sources) {
    if (!source) {
      continue;
    }

    if (isString(source)) {
      // source 可能是:
      // 1. CSS 字符串片段如 `text-align: center;`（node.style / katana-paragraph.style）
      // 2. 纯 align 字符串如 `center`（resolvedTextStyle.textAlign 在某些 mock 下
      //    通过 StyleSheet.flatten 之后会是字符串, 或 ListElement.format 字段直接
      //    写的是 `'center'` 经 resolveFormatStyle 转为 { textAlign: 'center' }）。
      const trimmed = source.trim().toLowerCase();
      if (trimmed === 'left' || trimmed === 'center' || trimmed === 'right') {
        return trimmed;
      }

      const align = tryParseTextAlign(source);
      if (align) {
        return align;
      }

      continue;
    }

    // resolvedTextStyle.textAlign 走 React TextStyle 的 textAlign（如 'center'），
    // 直接当合法值用 —— 与历史行为对齐（旧 inline 条件也只接受
    // 'center'/'right'/'left' 三态）。
    if (source === 'center' || source === 'right' || source === 'left') {
      return source;
    }
  }

  return DEFAULT_EDITOR_TEXT_STYLE.align;
}

function parseFontFamily(style?: string | null): EditorTextFontFamily {
  if (!style) {
    return DEFAULT_EDITOR_TEXT_STYLE.fontFamily;
  }

  const match = style.match(/font-family\s*:\s*([^;]+)/i);
  const firstFamily = match?.[1]?.split(',')[0]?.replace(/['"]/g, '').trim();
  if (
    !firstFamily ||
    /^(inherit|initial|revert(?:-layer)?|unset)$/i.test(firstFamily) ||
    firstFamily.startsWith('var(')
  ) {
    return DEFAULT_EDITOR_TEXT_STYLE.fontFamily;
  }
  const foundOption = TEXT_FONT_OPTIONS.find(
    option => option.cssValue?.toLowerCase() === firstFamily.toLowerCase(),
  );
  // Web FontFamilyDropDown.tsx stores real names; preserve the first candidate,
  // not a generic fallback later in the list (e.g. Montserrat, sans-serif).
  return foundOption?.value ?? firstFamily;
}

function findFirstTextNode(node?: RichTextNode | null): RichTextNode | null {
  if (!node) {
    return null;
  }

  if (isString(node.text) && node.text.trim()) {
    return node;
  }

  for (const child of node.children ?? []) {
    const found = findFirstTextNode(child);

    if (found) {
      return found;
    }
  }

  return null;
}

/**
 * 在 wrapper 节点（extended-quote / extended-listitem / list）的**直接子**里
 * 找第一个承载 paragraph 级 style（text-align）的子节点。
 *
 * Web Lexical 的对齐写入约定有两种，按节点类型不同：
 * - **extended-quote**: 对齐写在 inner `katana-paragraph` 的
 *   `style: "text-align: center;"`；outer quote 自身 `style` 只放 `font-size: ...;`
 *   所以 fallback 到 inner paragraph.style 是 quote 唯一 align 来源。
 * - **extended-listitem**: 对齐写在 outer `extended-listitem.format` 字段
 *   (Lexical ElementFormat, 字符串 "left"|"center"|"right"|"justify")，
 *   在 `inferTextStyleFromNode` 中走 `resolveFormatStyle(node.format)` 主路径。
 *   inner paragraph.style 的 fallback **仅作为旧版本 App 输出 JSON 的向后兼容**：
 *   早期 App 把 listitem align 写在 inner katana-paragraph.style, 那条 fallback
 *   路径让旧数据能读回 center/right。
 *
 * 返回的是**直接子**，不递归 —— 因为 quote/listitem 的 paragraph 一定是它
 * 自己直接 child，递归会误抓到 listitem 内嵌的深层 paragraph 这种不该
 * 影响 outer align 的场景。
 */
const PARAGRAPH_CHILD_NODE_TYPES = new Set([
  'katana-paragraph',
  'paragraph',
  'extended-paragraph',
]);

function findFirstParagraphChildNode(
  node?: RichTextNode | null,
): RichTextNode | null {
  if (!node?.children?.length) {
    return null;
  }

  return (
    node.children.find(
      child =>
        isString(child.type) &&
        PARAGRAPH_CHILD_NODE_TYPES.has(child.type.toLowerCase()),
    ) ?? null
  );
}

function hasTextDecoration(
  textDecorationLine: TextStyle['textDecorationLine'] | undefined,
  target: 'line-through' | 'underline',
) {
  return isString(textDecorationLine)
    ? textDecorationLine.split(/\s+/).includes(target)
    : false;
}

function isBoldFontWeight(fontWeight?: TextStyle['fontWeight']) {
  if (!fontWeight) {
    return false;
  }

  if (fontWeight === 'bold') {
    return true;
  }

  const numericFontWeight = Number.parseInt(`${fontWeight}`, 10);

  return Number.isFinite(numericFontWeight) && numericFontWeight >= 600;
}

function isHeadingText(node: RichTextNode) {
  return (
    node.type?.toLowerCase() === 'heading' ||
    node.type?.toLowerCase() === 'extended-heading' ||
    /^h[1-6]$/i.test(node.tag ?? '')
  );
}

function resolveTextSizeFromFontSize(fontSize?: number): EditorTextSize {
  if (!isNumber(fontSize) || !Number.isFinite(fontSize)) {
    return DEFAULT_EDITOR_TEXT_STYLE.size;
  }

  const closest = minBy(
    Object.entries(TEXT_SIZE_PRESETS) as [
      EditorTextSize,
      { fontSize: number },
    ][],
    ([, preset]) => Math.abs(preset.fontSize - fontSize),
  );
  return closest?.[0] ?? DEFAULT_EDITOR_TEXT_STYLE.size;
}

export function inferTextStyleFromNode(
  node: RichTextNode,
  defaultStyle?: EditorTextStyle,
): EditorTextStyle {
  const firstTextNode = findFirstTextNode(node);
  const firstParagraphChildNode = findFirstParagraphChildNode(node);
  const tag = isString(node.tag) ? node.tag.toLowerCase() : '';
  const isHeading = isHeadingText(node);
  const styleSource = [
    node.style,
    node.textStyle,
    firstTextNode?.style,
    firstTextNode?.textStyle,
  ]
    .filter(Boolean)
    .join('; ');
  const baseTextStyle = isHeading
    ? (HEADING_TEXT_STYLE_MAP[tag] ?? HEADING_TEXT_STYLE_MAP.h2)
    : defaultStyle
      ? getEditorNativeTextStyle(defaultStyle)
      : DEFAULT_PARAGRAPH_TEXT_STYLE;
  // resolvedTextStyle 含 fontSize / lineHeight / align 等段落级属性，
  // 需要 firstTextNode?.style 来继承子节点的字号/行高（某些后端把 fontSize
  // 写在 inline 节点上）。但 bold / italic / strikethrough / underline
  // 不应从第一个子节点继承——它们是 inline 格式，由 inferTextStyleFromInlineNode
  // 逐 run 处理。如果把 firstTextNode.format 的 fontWeight 合入段落样式，
  // inferTextStyleFromInlineNode 的 OR 逻辑（parentStyle.bold || child.bold）
  // 会把 inline bold 扩散到同段所有 run，导致保存时 format 位掩码全段变 1。
  const explicitTextStyle = parseCssTextStyle(
    node.style,
    node.textStyle,
    firstTextNode?.style,
    firstTextNode?.textStyle,
  );
  const resolvedTextStyle = mergeTextStyles(
    baseTextStyle,
    explicitTextStyle,
    resolveFormatStyle(node.format ?? node.textFormat),
    resolveFormatStyle(firstTextNode?.format ?? firstTextNode?.textFormat),
  );
  // 段落自身的 bold/italic 只取 node 自己的 format + CSS fontWeight/fontStyle，
  // 排除 firstTextNode?.format 的干扰。
  const nodeOnlyTextStyle = mergeTextStyles(
    baseTextStyle,
    parseCssTextStyle(node.style, node.textStyle),
    resolveFormatStyle(node.format ?? node.textFormat),
  );
  const fontSize = resolvedTextStyle.fontSize;
  const paragraphFontLineHeight =
    (node.type === 'katana-paragraph' || node.type === 'paragraph') &&
    explicitTextStyle.fontSize !== undefined &&
    explicitTextStyle.fontSize !== EDITOR_BODY_FONT_SIZE &&
    explicitTextStyle.lineHeight === undefined
      ? getEditorParagraphLineHeight(explicitTextStyle.fontSize)
      : undefined;
  const lineHeight = paragraphFontLineHeight ?? resolvedTextStyle.lineHeight;
  const align = pickAlignFromSources([
    resolvedTextStyle.textAlign,
    node.style,
    // Quote/listitem 的 text-align 写在 inner katana-paragraph 上而不是 outer
    // wrapper 上（Web Lexical 约定）。普通段落没有 paragraph 类直接子，
    // firstParagraphChildNode 为 null，fallback 链自然不触发，零回归。
    firstParagraphChildNode?.style,
  ]);

  return {
    align,
    bold: isBoldFontWeight(nodeOnlyTextStyle.fontWeight),
    color: isString(resolvedTextStyle.color)
      ? resolvedTextStyle.color
      : undefined,
    fontFamily: /font-family\s*:/i.test(styleSource)
      ? parseFontFamily(styleSource)
      : (defaultStyle?.fontFamily ?? parseFontFamily(styleSource)),
    fontSize,
    italic: nodeOnlyTextStyle.fontStyle === 'italic',
    lineHeight,
    size: resolveTextSizeFromFontSize(fontSize ?? baseTextStyle.fontSize),
    strikethrough: hasTextDecoration(
      resolvedTextStyle.textDecorationLine,
      'line-through',
    ),
    underline: hasTextDecoration(
      resolvedTextStyle.textDecorationLine,
      'underline',
    ),
  };
}

export function inferTextStyleFromInlineNode(
  node: RichTextNode,
  parentNode: RichTextNode,
  defaultStyle?: EditorTextStyle,
): EditorTextStyle {
  const parentIsHeading = isHeadingText(parentNode);
  // The view baseline already resolves parent typography; a descendant cannot seed sibling styles.
  const parentStyle = inferTextStyleFromNode(
    defaultStyle || parentIsHeading
      ? { ...parentNode, children: undefined }
      : parentNode,
    defaultStyle,
  );

  const styleSource = [
    parentNode.style,
    parentNode.textStyle,
    node.style,
    node.textStyle,
  ]
    .filter(Boolean)
    .join('; ');
  const inlineFormat = resolveFormatStyle(node.format ?? node.textFormat, {
    includeScriptStyle: false,
  });
  const inlineCss = parseCssTextStyle(node.style, node.textStyle);
  const resolvedTextStyle = mergeTextStyles(
    parseCssTextStyle(
      parentNode.style,
      parentNode.textStyle,
      node.style,
      node.textStyle,
    ),
    resolveFormatStyle(parentNode.format ?? parentNode.textFormat, {
      includeScriptStyle: false,
    }),
    parentIsHeading ? inlineCss : undefined,
    inlineFormat,
  );
  const fontSize =
    isNumber(resolvedTextStyle.fontSize) &&
    Number.isFinite(resolvedTextStyle.fontSize)
      ? resolvedTextStyle.fontSize
      : parentStyle.fontSize;
  const lineHeight =
    isNumber(resolvedTextStyle.lineHeight) &&
    Number.isFinite(resolvedTextStyle.lineHeight)
      ? resolvedTextStyle.lineHeight
      : parentStyle.lineHeight;

  // Web RichTextFontBackgroundColorsMenuContent.tsx:162–170 applies
  // background-color to the selected text nodes.
  const { backgroundColor } = inlineCss;
  const fontWeight = /^(?:[1235689]00)$/.test(String(inlineCss.fontWeight))
    ? (String(inlineCss.fontWeight) as EditorTextStyle['fontWeight'])
    : undefined;
  return {
    align: parentStyle.align,
    backgroundColor: isString(backgroundColor) ? backgroundColor : undefined,
    bold: fontWeight
      ? hasFormat(node, FORMAT_FLAGS.bold)
      : parentIsHeading && resolvedTextStyle.fontWeight !== undefined
        ? isBoldFontWeight(resolvedTextStyle.fontWeight)
        : parentStyle.bold || isBoldFontWeight(resolvedTextStyle.fontWeight),
    color: isString(resolvedTextStyle.color)
      ? resolvedTextStyle.color
      : parentStyle.color,
    fontFamily: /font-family\s*:/i.test(styleSource)
      ? parseFontFamily(styleSource)
      : (defaultStyle?.fontFamily ?? parseFontFamily(styleSource)),
    fontSize,
    fontWeight,
    italic:
      parentIsHeading && resolvedTextStyle.fontStyle !== undefined
        ? resolvedTextStyle.fontStyle === 'italic'
        : parentStyle.italic || resolvedTextStyle.fontStyle === 'italic',
    letterSpacing: inlineCss.letterSpacing,
    lineHeight,
    size: resolveTextSizeFromFontSize(fontSize),
    subscript:
      parentStyle.subscript === true ||
      hasFormat(parentNode, FORMAT_FLAGS.subscript) ||
      hasFormat(node, FORMAT_FLAGS.subscript),
    superscript:
      parentStyle.superscript === true ||
      hasFormat(parentNode, FORMAT_FLAGS.superscript) ||
      hasFormat(node, FORMAT_FLAGS.superscript),
    strikethrough:
      parentStyle.strikethrough ||
      hasTextDecoration(resolvedTextStyle.textDecorationLine, 'line-through'),
    underline:
      parentStyle.underline ||
      hasTextDecoration(resolvedTextStyle.textDecorationLine, 'underline'),
  };
}
