/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node tags, native sizing and paragraph feedback.
 */
import { isNumber } from 'es-toolkit';

import {
  parseEnrichedHtmlToTextBlock as parseRuns,
  buildEnrichedHtmlFromTextBlock as renderRuns,
} from "../../editor/serialization/html-runs";

import {
  DEFAULT_PARAGRAPH_TEXT_STYLE,
  getEditorParagraphLineHeight,
} from '../../editor/constants';
import { DEFAULT_EDITOR_TEXT_STYLE } from '../../editor/core/text/constants';
import type { EditorTextRun, EditorTextStyle } from '../../editor/edit/types';
import { hasHeadingTypographyOverride } from './headingSource';
import type { EditorTextBlockData, EditorTextHeadingTag } from './types';

export { restoreEditorLineHeightFromBlockStyle } from '../../editor/serialization/html-runs';
const DEFAULT_PARAGRAPH_FONT_SIZE = DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize ?? 14;
const INDENT_NBSP_PER_LEVEL = 2;
const INDENT_NBSP_CHAR = '\u00A0';
/**
 * 将 block.sourceNode.indent 序列化为 `\u00A0\u00A0...` 前导序列。
 *
 * 原生 react-native-enriched 不支持 indent/outdent（参见
 * StyleHeaders.h 的 paragraph style 全集），这里用前导 NBSP 模拟。
 *
 * 必须用 `\u00A0` Unicode 字符而不是 `&nbsp;` HTML entity：
 * 原生 HtmlParser 不会解码 HTML entity（`&nbsp;` 会原样字面显示），
 * 但 `\u00A0` 作为普通文本字符会被 textView 如实渲染成不间断空格。
 */
function buildIndentPrefix(block: EditorTextBlockData): string {
  // 列表层级由 React marker + bodyJson.listitem.indent 负责，不能把层级再次
  // 注入 native HTML，否则列表正文会出现额外 NBSP。sourceNode.indent 仍服务
  // 普通段落和 layout column 的旧缩进语义。
  if (block.listType != null) {
    return '';
  }

  const indentLevel =
    isNumber(block.sourceNode?.indent) && block.sourceNode.indent > 0
      ? block.sourceNode.indent
      : 0;

  if (indentLevel <= 0) {
    return '';
  }

  const count = indentLevel * INDENT_NBSP_PER_LEVEL;

  return INDENT_NBSP_CHAR.repeat(count);
}

/**
 * 为 `<p>`/`<h1..6>` 这种 block-level 标签生成 ` style="..."` 属性。
 *
 * **text-align** —— 与原生 `cssValueForAlignment` (iOS) / `getAlignmentStyleAttr`
 * (Android) 一致：natural/left 视为默认值不输出；其余对齐值序列化为
 * `text-align: center` 格式（冒号后带空格，与 iOS cssValueForAlignment 输出一致）。
 * 反序列化正则两端都为 `text-align\s*:\s*`，空格不影响解析。
 * react-native-enriched 0.8.0 起原生 HtmlParser 才会解析此 style 属性。
 *
 * **font-size** —— 仅在普通段落（block.heading === null）且字号 ≠ 默认 body 14 时输出。
 * 这是方案 A 的关键：让原生 EnrichedTextInput 在 setValue 时通过 inline style 与
 * iOS HtmlParser 解析（与 color/font-family 同一套 CSS 解析路径）拿到段落级字号，
 * 避免 heading 之外的自定义字号（例如 web 下发的 `font-size: 1.875rem=30px`）
 * 在切到 native 输入框后 fallback 到默认 body 14。
 *
 * heading 标签不输出 font-size —— 由 native HeadingStyleBase.applyStyling 从
 * HEADING_TEXT_STYLE_MAP 自行应用预设字号，inline style 与 heading 段落级 paragraphStyle
 * 叠加会让 RState/native 解析关系复杂化（且 heading 字号已由 EDITOR_HEADING_HTML_STYLE
 * 注入 config）。
 */
function buildBlockStyleAttr(
  block: EditorTextBlockData,
  options: {
    nativeLineHeight?: boolean;
    headingTypographyOverride?: boolean;
  } = {},
): string {
  const declarations: string[] = [];

  if (block.style.align && block.style.align !== 'left') {
    declarations.push(`text-align: ${block.style.align}`);
  }

  // heading 块不输出 inline font-size（native 走 heading 段落级 style）。
  // 只在普通段落且字号非默认时输出，让原生 HtmlParser 把字号应用到 typingAttributes。
  if (
    !block.heading &&
    isNumber(block.style.fontSize) &&
    Number.isFinite(block.style.fontSize) &&
    (options.nativeLineHeight ||
      block.style.fontSize !== DEFAULT_PARAGRAPH_FONT_SIZE)
  ) {
    declarations.push(`font-size: ${block.style.fontSize}px`);
  }

  if (
    options.nativeLineHeight &&
    (!block.heading || options.headingTypographyOverride) &&
    isNumber(block.style.lineHeight) &&
    Number.isFinite(block.style.lineHeight)
  ) {
    declarations.push(`line-height: ${block.style.lineHeight}px`);
  }

  if (declarations.length === 0) {
    return '';
  }

  return ` style="${declarations.join('; ')}"`;
}

export function buildEnrichedHtmlFromTextBlock(
  block: EditorTextBlockData,
  options: {
    nativeLineHeight?: boolean;
    nativeFontSize?: boolean;
    headingTypographyOverride?: boolean;
  } = {},
) {
  return renderRuns(block, {
    ...options,
    tagName: block.heading ?? 'p',
    styleAttribute: buildBlockStyleAttr(block, options),
    prefix: buildIndentPrefix(block),
  });
}
export function parseEnrichedHtmlToTextBlock(
  html: string,
  style: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
  previousRuns?: readonly EditorTextRun[],
  currentData?: EditorTextBlockData,
) {
  const parsed = parseRuns(html, style, previousRuns);
  const tag = html.match(/<h([1-6])(?:\s|>)/i);
  return {
    ...parsed,
    sourceNode:
      parsed.indent > 0 || currentData?.sourceNode
        ? { ...currentData?.sourceNode, indent: parsed.indent }
        : undefined,
    heading: tag ? (`h${tag[1]}` as EditorTextHeadingTag) : null,
    blockQuote: /<blockquote(?:\s|>)/i.test(html),
  };
}
/**
 * 供 native 编辑输入使用的 HTML 投影。
 * 原生输入沿用普通段落的字号比例与显式行高。
 * bodyJson serializer 不走此投影，因此不会改写 Web 的原始 line-height。
 */
export function buildNativeEnrichedHtmlFromTextBlock(
  block: EditorTextBlockData,
) {
  const headingTypographyOverride = hasHeadingTypographyOverride(block);
  const isParagraph = !block.heading && !block.listType && !block.blockQuote;
  const normalizeNativeLineHeight = (
    style: EditorTextStyle,
  ): EditorTextStyle => ({
    ...style,
    lineHeight: isParagraph
      ? getEditorParagraphLineHeight(style.fontSize, style.lineHeight)
      : style.lineHeight,
  });

  // Empty heading tags alone cannot attach native font/paragraph attributes.
  // Prime the native projection only; parsing strips this invisible character.
  const runs =
    block.heading && !block.text && !block.runs.some(run => run.text)
      ? [
          {
            text: '\u200B',
            style: headingTypographyOverride
              ? block.style
              : { ...block.style, bold: true },
          },
        ]
      : block.runs;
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
      nativeFontSize: !block.heading || headingTypographyOverride,
      nativeLineHeight: true,
      headingTypographyOverride,
    },
  );
}
