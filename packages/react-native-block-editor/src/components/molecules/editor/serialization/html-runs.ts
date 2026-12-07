/**
 * serialization/html-runs — HTML ↔ EditorTextRun[] 双向转换。
 * 用于富文本编辑器与 Web bridge 之间的内容交换。
 */
import { isNumber } from 'es-toolkit';
import { processColor } from 'react-native';

import { DEFAULT_EDITOR_TEXT_STYLE } from "../core/text/constants";

import { getEditorParagraphLineHeight } from '../constants';
import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type {
  EditorTextBlockData,
  EditorTextRun,
  EditorTextStyle,
} from '../edit/types';
import { isDefaultTextColor } from '../utils/colors';

// ---------------------------------------------------------------------------
// HTML 转义 / 解码
// ---------------------------------------------------------------------------

function escapeHtmlText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------------------
// EditorTextRun[] → HTML（用于向富文本编辑器输送内联 HTML）
// ---------------------------------------------------------------------------

/**
 * b → i → u → s → a 依序包裹；protected token 与普通 run 共用同一包裹顺序。
 */
function wrapWithBiUsAndLink(content: string, run: EditorTextRun) {
  let wrapped = content;
  if (run.style.bold) {
    wrapped = `<b>${wrapped}</b>`;
  }
  if (run.style.italic) {
    wrapped = `<i>${wrapped}</i>`;
  }
  if (run.style.underline) {
    wrapped = `<u>${wrapped}</u>`;
  }
  if (run.style.strikethrough) {
    wrapped = `<s>${wrapped}</s>`;
  }
  if (run.style.subscript) {
    wrapped = `<sub>${wrapped}</sub>`;
  }
  if (run.style.superscript) {
    wrapped = `<sup>${wrapped}</sup>`;
  }
  if (run.link) {
    wrapped = `<a href="${escapeHtmlText(run.link.url)}"${run.link.key ? ` data-rte-link-id="${escapeHtmlText(run.link.key)}"` : ''}>${wrapped}</a>`;
  }
  return wrapped;
}

function getRunHtml(
  run: EditorTextRun,
  text: string,
  nativeFontSize = false,
  viewStyle?: string,
  forInlineInput = false,
) {
  // Native HTML uses App display points; the JSON serializer owns the -1 offset.
  const declarations: string[] = [];
  if (
    run.style.color &&
    (run.colorExplicit || !isDefaultTextColor(run.style.color))
  )
    declarations.push(`color: ${run.style.color}`);
  if (run.style.backgroundColor) {
    // Convert React Native's ARGB value into CSS #RRGGBBAA for the native span.
    const color = processColor(run.style.backgroundColor);
    if (typeof color === 'number') {
      const argb = (color >>> 0).toString(16).padStart(8, '0');
      const alpha = argb.slice(0, 2);
      declarations.push(
        `background-color: #${argb.slice(2)}${alpha === 'ff' ? '' : alpha}`,
      );
    }
  }
  if (
    nativeFontSize &&
    isNumber(run.style.fontSize) &&
    Number.isFinite(run.style.fontSize) &&
    run.style.fontSize > 0
  ) {
    declarations.push(`font-size: ${run.style.fontSize}px`);
  }
  const inlineStyle = declarations.length
    ? ` style="${escapeHtmlText(declarations.join('; '))}"`
    : '';
  const encodedText = forInlineInput
    ? escapeHtmlText(text).replace(/\n/g, '<br/>')
    : escapeHtmlText(text);
  // Protected inline token — output generic internal marker.
  // 外层包裹 BIUS/LINK/COLOR（与普通 run 一致）
  if (run.protectedToken) {
    let content = `<span data-variable="${escapeHtmlText(run.protectedToken)}"${inlineStyle}>${encodedText}</span>`;
    content = wrapWithBiUsAndLink(content, run);
    if (forInlineInput) return wrapWithInlinePath(content, run);

    // Keep an invisible, unstyled boundary outside the token wrappers. iOS
    // TextKit otherwise extends the token's attributed range when punctuation
    // is deleted and the next character is typed at the token end.
    return `${content}\u200B`;
  }

  let content = wrapWithBiUsAndLink(encodedText, run);

  // 正文颜色覆盖会生成 span；未声明的默认黑色由输入框 style 继承，避免锁死主题默认色。
  if (inlineStyle || viewStyle) {
    const viewStyleAttr = viewStyle
      ? ` data-rte-view-style="${escapeHtmlText(viewStyle)}"`
      : '';
    content = `<span${inlineStyle}${viewStyleAttr}>${content}</span>`;
  }

  return wrapWithInlinePath(content, run);
}

function wrapWithInlinePath(content: string, run: EditorTextRun) {
  const path = run.inlineContainers?.map(wrapper => wrapper.key).join('/');
  return path
    ? `<span data-rte-inline-path="${escapeHtmlText(path)}">${content}</span>`
    : content;
}

/** Write a contiguous editable input back through the existing HTML envelope. */
export function buildInlineTextInputHtml(
  runs: readonly EditorTextRun[],
  tagName: string,
  styleAttribute: string,
) {
  const content = runs
    .map(run => getRunHtml(run, run.text, true, undefined, true))
    .join('');
  return `<html><${tagName}${styleAttribute}>${content}</${tagName}></html>`;
}

function buildRunsStyleAttribute(
  block: EditorTextBlockData,
  nativeLineHeight = false,
): string {
  const declarations: string[] = [];
  if (block.style.align && block.style.align !== 'left')
    declarations.push(`text-align: ${block.style.align}`);
  if (
    isNumber(block.style.fontSize) &&
    Number.isFinite(block.style.fontSize) &&
    (nativeLineHeight ||
      block.style.fontSize !== DEFAULT_EDITOR_TEXT_STYLE.fontSize)
  )
    declarations.push(`font-size: ${block.style.fontSize}px`);
  if (
    nativeLineHeight &&
    isNumber(block.style.lineHeight) &&
    Number.isFinite(block.style.lineHeight)
  )
    declarations.push(`line-height: ${block.style.lineHeight}px`);
  return declarations.length ? ` style="${declarations.join('; ')}"` : '';
}

export function buildEnrichedHtmlFromTextBlock(
  block: EditorTextBlockData,
  options: {
    nativeLineHeight?: boolean;
    nativeFontSize?: boolean;
    tagName?: string;
    styleAttribute?: string;
    prefix?: string;
    viewRunStyle?: (index: number) => string | undefined;
  } = {},
) {
  // 空 runs + 空 text → 不输出内容
  if (!block.runs.length && !block.text) {
    return '';
  }

  const blockTagName = options.tagName ?? 'p';
  const alignAttr =
    options.styleAttribute ??
    buildRunsStyleAttribute(block, options.nativeLineHeight);
  const indentPrefix = options.prefix ?? '';

  // 空 runs + 有 text → 纯文本
  if (!block.runs.length) {
    return `<html><${blockTagName}${alignAttr}>${indentPrefix}${escapeHtmlText(block.text)}</${blockTagName}></html>`;
  }

  const htmlParts: string[] = [];

  block.runs.forEach((run, runIndex) => {
    const segments = run.text.split('\n');

    segments.forEach((segment, index) => {
      if (index > 0) {
        htmlParts.push('<br/>');
      }

      if (!segment) {
        return;
      }

      htmlParts.push(
        getRunHtml(
          run,
          segment,
          options.nativeFontSize,
          options.viewRunStyle?.(runIndex),
        ),
      );
    });
  });

  // 必须带 <html> 包装：iOS 原生 EnrichedTextInput 的 initiallyProcessHtml
  // 只处理以 <html>...</html> 包裹的输入（长度≥13 且首尾匹配），
  // 否则把整个字符串当纯文本设入 textView，导致 HTML 标签被原样显示。
  //
  // text-align 需要按原生序列化格式注入：` style="text-align: center"`
  // （注意冒号后带空格，与 iOS cssValueForAlignment 输出一致）。
  // 反序列化正则两端都为 `text-align\s*:\s*`，空格不影响解析，但与原生输出对齐
  // 可保证 round-trip 后字节一致。
  // react-native-enriched 0.8.0 起原生 HtmlParser 才会解析此 style 属性
  // （iOS: AlignmentUtils.alignmentFromStyleParams；Android: CSS_ALIGNMENT_PATTERN）。
  return `<html><${blockTagName}${alignAttr}>${indentPrefix}${htmlParts.join('')}</${blockTagName}></html>`;
}

/**
 * 供 native 编辑输入使用的 HTML 投影。
 * 原生输入沿用普通段落的字号比例与显式行高。
 * bodyJson serializer 不走此投影，因此不会改写 Web 的原始 line-height。
 */
export function buildNativeEnrichedHtmlFromTextBlock(
  block: EditorTextBlockData,
  registry?: WidgetRegistry,
) {
  const external = registry?.getByKey('text')?.textBlocks?.native;
  if (external) return external.toHtml(block);
  const normalizeNativeLineHeight = (
    style: EditorTextStyle,
  ): EditorTextStyle => ({
    ...style,
    lineHeight: getEditorParagraphLineHeight(style.fontSize, style.lineHeight),
  });

  const runs = block.runs;
  return buildEnrichedHtmlFromTextBlock(
    {
      ...block,
      runs: runs.map(run => ({
        ...run,
        style: normalizeNativeLineHeight(run.style),
      })),
      style: normalizeNativeLineHeight(block.style),
    },
    {
      // HeadingStyleBase owns preset sizes; imported run sizes must not override it.
      nativeFontSize: true,
      nativeLineHeight: true,
    },
  );
}

/** native HTML 回流时把编辑态投影的行高还原为 block 的源行高。 */
export function restoreEditorLineHeightFromBlockStyle(
  runs: EditorTextRun[],
  style: EditorTextStyle,
): EditorTextRun[] {
  return runs.map(run => ({
    ...run,
    style: { ...run.style, lineHeight: style.lineHeight },
  }));
}

// ---------------------------------------------------------------------------
// HTML → EditorTextRun[]（用于从富文本编辑器接收内联 HTML）
// ---------------------------------------------------------------------------

export { parseEnrichedHtmlToTextBlock } from './htmlRunParsing';
