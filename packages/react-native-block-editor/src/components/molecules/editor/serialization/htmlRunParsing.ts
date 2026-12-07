/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Native HTML parsing into generic runs and whitespace offsets.
 */
import { isEqual } from 'es-toolkit';
import { findLast } from 'es-toolkit/compat';

import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type {
  EditorTextBlockData,
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextStyle,
} from '../edit/types';
import { isDefaultTextColor } from '../utils/colors';
import { parseCssDeclarations } from '../utils/textStyles';

/**
 * 每级缩进对应的不间断空格数。
 *
 * 用 NBSP (\u00A0) 而不是普通空格：原生 HtmlParser 的 GumboNormalizer 会
 * collapse 普通空格，但 NBSP 是 non-breaking，会被如实保留。
 *
 * NBSP 的字符宽度跟随字号，与 view 模式 paddingLeft=24px 不严格对齐，
 * 但默认字号下视觉接近。这里只追求“看得见”而非像素级一致。
 */
const INDENT_NBSP_PER_LEVEL = 2;

/**
 * 去除原生 EnrichedTextInput 输出的 <html>/<body> 包装。
 *
 * iOS 原生组件 parseToHtmlFromRange 输出格式为：
 *   `<html>\n<p>content</p>\n</html>`
 * 我们的解析器只需要段落内容，包装标签和结构换行应剥除。
 */
function stripEnvelopeMarkup(html: string) {
  let result = html;

  // 去除 <html>...</html> 包装和相邻换行
  if (result.startsWith('<html>')) {
    result = result.slice(6);
  }
  if (result.startsWith('\n')) {
    result = result.slice(1);
  }
  if (result.endsWith('</html>')) {
    result = result.slice(0, -7);
  }
  if (result.endsWith('\n')) {
    result = result.slice(0, -1);
  }

  // 去除 <body>...</body> 包装
  const bodyOpen = '<body>';
  const bodyClose = '</body>';
  if (result.startsWith(bodyOpen)) {
    result = result.slice(bodyOpen.length);
  }
  if (result.endsWith(bodyClose)) {
    result = result.slice(0, -bodyClose.length);
  }

  return result;
}

function decodeHtmlText(value: string) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

/**
 * 从带前导空格（NBSP 或普通空格）的纯文本里提取首段缩进级别 + 剥离后的文本。
 *
 * native 编辑器在 onChange 时输出的 HTML 会把 NBSP 当作普通文本输出（iOS/Android
 * 均会忠实保留 \u00A0）；同时项目内 JS 路径的 `decodeHtmlText` 会把 `&nbsp;`
 * 还原为普通空格 `' '`。两种前导形式都视为 indent prefix，保证两条路径都能 round-trip。
 */
function stripIndentPrefix(text: string): { indent: number; text: string } {
  // 混合前导也兼容：例如 native 边界场景下 \u00A0 + ' ' 交错出现
  const match = text.match(/^[\u00A0 ]+/);

  if (!match) {
    return { indent: 0, text };
  }

  const prefixLen = match[0].length;
  const indentLevel = Math.floor(prefixLen / INDENT_NBSP_PER_LEVEL);

  return {
    indent: indentLevel,
    text: text.slice(prefixLen),
  };
}

type ParsedInlineStyleState = {
  backgroundColorStack: (string | undefined)[];
  boldDepth: number;
  // 嵌套 <span style="color: ..."> 栈；空栈表示未显式设色，回落到 fallbackStyle.color
  colorStack: string[];
  fontSizeStack: (number | undefined)[];
  italicDepth: number;
  linkStack: (EditorTextLinkDraft | undefined)[];
  inlinePathStack: EditorTextRun['inlineContainers'][];
  strikeDepth: number;
  subscriptDepth: number;
  superscriptDepth: number;
  underlineDepth: number;
  /** 待处理的 protected inline token key（如 'first_name'）。 */
  pendingProtectedToken?: string | null;
};

function getStyleFromParsedState(
  state: ParsedInlineStyleState,
  fallbackStyle: EditorTextStyle,
) {
  // 未带色的内层 span 继承最近的外层显式色；没有声明时才用正文模型默认色。
  const activeColor = findLast(state.colorStack, color => Boolean(color));

  return {
    ...fallbackStyle,
    backgroundColor: findLast(state.backgroundColorStack, Boolean),
    bold: state.boldDepth > 0,
    color: activeColor || fallbackStyle.color,
    // 栈是外层 → 内层压入，取最内层（最后一个）声明的字号。
    fontSize:
      findLast(state.fontSizeStack, size => size !== undefined) ??
      fallbackStyle.fontSize,
    italic: state.italicDepth > 0,
    subscript: state.subscriptDepth > 0,
    superscript: state.superscriptDepth > 0,
    strikethrough: state.strikeDepth > 0,
    underline: state.underlineDepth > 0,
  } satisfies EditorTextStyle;
}

function normalizeParsedRuns(
  runs: EditorTextRun[],
  preserveTokenBoundaries = false,
) {
  const normalizedRuns: EditorTextRun[] = [];

  runs.forEach(run => {
    if (!run.text) {
      return;
    }

    const previousRun = normalizedRuns.at(-1);
    const sameStyle =
      previousRun &&
      previousRun.style.bold === run.style.bold &&
      previousRun.style.italic === run.style.italic &&
      previousRun.style.strikethrough === run.style.strikethrough &&
      previousRun.style.underline === run.style.underline &&
      previousRun.style.align === run.style.align &&
      previousRun.style.backgroundColor === run.style.backgroundColor &&
      previousRun.style.color === run.style.color &&
      Boolean(previousRun.colorExplicit) === Boolean(run.colorExplicit) &&
      previousRun.style.fontFamily === run.style.fontFamily &&
      previousRun.style.fontSize === run.style.fontSize &&
      previousRun.style.lineHeight === run.style.lineHeight &&
      previousRun.style.subscript === run.style.subscript &&
      previousRun.style.superscript === run.style.superscript &&
      previousRun.style.size === run.style.size;
    const sameLink =
      (previousRun?.link?.url ?? '') === (run.link?.url ?? '') &&
      previousRun?.link?.key === run.link?.key &&
      isEqual(previousRun?.link?.sourceNode, run.link?.sourceNode) &&
      isEqual(previousRun?.inlineContainers, run.inlineContainers);
    const sameProtectedToken =
      (previousRun?.protectedToken ?? null) === (run.protectedToken ?? null);

    if (
      previousRun &&
      sameStyle &&
      sameLink &&
      sameProtectedToken &&
      !(preserveTokenBoundaries && run.protectedToken)
    ) {
      previousRun.text += run.text;

      if (previousRun.link) {
        previousRun.link = {
          ...previousRun.link,
          text: previousRun.text,
        };
      }

      return;
    }

    normalizedRuns.push({
      ...run,
      link: run.link ? { ...run.link } : null,
      style: { ...run.style },
    });
  });

  return normalizedRuns;
}

function extractHref(tagSource: string) {
  const hrefMatch =
    tagSource.match(/href\s*=\s*"([^"]*)"/i) ??
    tagSource.match(/href\s*=\s*\\"([^\\"]*)\\"/i) ??
    tagSource.match(/href\s*=\s*'([^']*)'/i) ??
    tagSource.match(/href\s*=\s*([^\s>]+)/i);

  const rawHref = hrefMatch?.[1]?.replace(/^['"]|['"]$/g, '') ?? '';

  return rawHref ? decodeHtmlText(rawHref) : '';
}

function createRunFromHtmlText(
  text: string,
  state: ParsedInlineStyleState,
  fallbackStyle: EditorTextStyle,
): EditorTextRun {
  const activeLink = state.linkStack.at(-1);
  const wrappers = state.inlinePathStack.at(-1);
  const inline = wrappers?.length ? { inlineContainers: wrappers } : {};
  const style = getStyleFromParsedState(state, fallbackStyle);
  // HTML 显式声明了等于默认色的颜色时也要标 colorExplicit，
  // 序列化侧（getRunHtml）只对显式色输出 color span，保证 round-trip 不丢。
  const activeColor = findLast(state.colorStack, color => Boolean(color));
  const explicitColor =
    activeColor && isDefaultTextColor(activeColor)
      ? { colorExplicit: true }
      : {};

  const run: EditorTextRun = {
    ...inline,
    link: activeLink ? { ...activeLink, text } : null,
    ...explicitColor,
    style,
    text,
  };

  // Protected inline token — 标记 protected run 并清除 pending 状态
  if (state.pendingProtectedToken) {
    const tokenKey = state.pendingProtectedToken;
    state.pendingProtectedToken = null;
    return { ...run, protectedToken: tokenKey };
  }

  return run;
}

/** 开/闭标签 ±1 调整的嵌套深度字段；同义标签（b/strong 等）归并到同一字段。 */
type InlineStyleDepthField =
  | 'boldDepth'
  | 'italicDepth'
  | 'strikeDepth'
  | 'subscriptDepth'
  | 'superscriptDepth'
  | 'underlineDepth';

const TAG_TO_DEPTH_FIELD: Record<string, InlineStyleDepthField> = {
  b: 'boldDepth',
  del: 'strikeDepth',
  em: 'italicDepth',
  i: 'italicDepth',
  s: 'strikeDepth',
  strike: 'strikeDepth',
  strong: 'boldDepth',
  sub: 'subscriptDepth',
  sup: 'superscriptDepth',
  u: 'underlineDepth',
};

/** 闭合时产生段落断行的块级标签。 */
const BLOCK_TAG_SET = new Set([
  'blockquote',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'p',
]);

export function readInlineTextInputEnvelope(rawHtml: string) {
  const opening = stripEnvelopeMarkup(rawHtml)
    .trimStart()
    .match(/^<([a-z][\w-]*)\b([^>]*)>/i);
  const tag = opening?.[1].toLowerCase();
  if (!tag || !BLOCK_TAG_SET.has(tag)) return { tag: 'p', style: '' };
  return {
    tag,
    style: opening?.[2].match(/\sstyle\s*=\s*(["'])(.*?)\1/i)?.[2] ?? '',
  };
}

export function parseEnrichedHtmlToTextBlock(
  rawHtml: string,
  fallbackStyle: EditorTextStyle,
  previousRuns?: readonly EditorTextRun[],
): { runs: EditorTextRun[]; text: string; indent: number };
export function parseEnrichedHtmlToTextBlock(
  rawHtml: string,
  fallbackStyle: EditorTextStyle,
  previousRuns: readonly EditorTextRun[] | undefined,
  registry: WidgetRegistry | undefined,
  currentData?: EditorTextBlockData,
): Pick<EditorTextBlockData, 'runs' | 'text'> & Partial<EditorTextBlockData>;
export function parseEnrichedHtmlToTextBlock(
  rawHtml: string,
  fallbackStyle: EditorTextStyle,
  previousRuns: readonly EditorTextRun[] = [],
  registry?: WidgetRegistry,
  currentData?: EditorTextBlockData,
) {
  const external = registry?.getByKey('text')?.textBlocks?.native;
  if (external)
    return external.parseHtml(
      rawHtml,
      fallbackStyle,
      previousRuns,
      currentData,
    );
  return parseHtmlRuns(rawHtml, fallbackStyle, previousRuns);
}

/** Read the input projection without applying legacy native whitespace cleanup. */
export function parseInlineTextInputHtml(
  html: string,
  fallbackStyle: EditorTextStyle,
  previousRuns: readonly EditorTextRun[],
) {
  return parseHtmlRuns(html, fallbackStyle, previousRuns, true).runs;
}

function parseHtmlRuns(
  rawHtml: string,
  fallbackStyle: EditorTextStyle,
  previousRuns: readonly EditorTextRun[],
  preserveInputOffsets = false,
) {
  const links = new Map<string, EditorTextLinkDraft>();
  const wrappers = new Map<
    string,
    NonNullable<EditorTextRun['inlineContainers']>[number]
  >();
  for (const run of previousRuns) {
    if (run.link?.key) links.set(run.link.key, run.link);
    for (const wrapper of run.inlineContainers ?? [])
      wrappers.set(wrapper.key, wrapper);
  }
  // 预处理：去除 <html>/<body> 包装（原生组件输出带这些包装）
  const unenveloped = stripEnvelopeMarkup(rawHtml);

  // 防御性预解码：如果输入不包含 HTML 标签但包含 HTML 实体编码，
  // 说明 HTML 被二次编码了（例如 &lt;p&gt; 代替 <p>），先解码。
  const html =
    unenveloped.includes('<') || !unenveloped.includes('&')
      ? unenveloped
      : decodeHtmlText(unenveloped);

  const tagOrTextRegex = /<[^>]+>|[^<]+/g;
  const matches = html.match(tagOrTextRegex) ?? [];
  const runs: EditorTextRun[] = [];
  const styleState: ParsedInlineStyleState = {
    backgroundColorStack: [],
    boldDepth: 0,
    colorStack: [],
    fontSizeStack: [],
    italicDepth: 0,
    linkStack: [],
    inlinePathStack: [],
    strikeDepth: 0,
    subscriptDepth: 0,
    superscriptDepth: 0,
    underlineDepth: 0,
  };

  let hasTextContent = false;
  let pendingParagraphBreak = false;
  matches.forEach(token => {
    if (!token.startsWith('<')) {
      // ZWSP（U+200B）是 EnrichedTextInput 在空段切到 heading 时为让 native
      // HeadingStyleBase.applyStyling 能 enumerate 字符、把 paragraph style
      // 应用到 typingAttributes 而注入的占位（仅在 setValue('<h1></h1>') 的
      // 反向回写路径出现）。它对 React state 是冗余的——onChangeHtml 不会被
      // 自动 trim，需在反序列化入口统一剥掉，保持 React state 干净。
      const decodedText = decodeHtmlText(token).replace(/\u200B/g, '');

      // 剥掉前导/尾随的换行符。
      //
      // 普通段落路径下，`EnrichedTextInputView.mm#shouldChangeTextInRange:`
      // 已对 `[text isEqualToString:@"\n"]` 返回 NO，所以用户在普通段落中
      // 输入的 `\n` 永远不会进入 textStorage，因而也不会出现在 text token
      // 内部。token 中残留的 `\n`/`\r` 全部来自原生 HTML 输出的格式化美化：
      // 例如 list 场景 `<ul>\n<li>\nGgggg\n\n</li>\n</ul>`，tokenize 后会
      // 产出 `'\n'`（纯空白）或 `'\nGgggg\n\n'`（含前导/尾随换行）等 token。
      // 这些 leading/trailing `\r\n` 是排版 artifact，若不剥除会让 React
      // state 的 block.text 出现前导/尾随换行，触发后续 body JSON 序列化把
      // 单段拆成多段（幽灵空行）。普通空格（用户合法输入）则保留。
      const trimmedText = preserveInputOffsets
        ? decodedText
        : decodedText.replace(/^[\r\n]+|[\r\n]+$/g, '');

      // 字号/颜色 span 内单独的空格、NBSP、Tab 是正文 run，不能按美化空白丢弃。
      // 含 CR/LF 的纯空白仍视为 native 排版；span 外的结构空白也继续过滤，
      // 避免 list/paragraph 标签之间的缩进被写成正文或幽灵段落。
      const isInlineWhitespace =
        styleState.fontSizeStack.length > 0 &&
        trimmedText.length > 0 &&
        !/[\r\n]/.test(decodedText);
      // buildIndentPrefix 在字号 span 前输出成对 NBSP；保留到下方统一提取 indent。
      const isIndentPrefix =
        !hasTextContent &&
        styleState.fontSizeStack.length === 0 &&
        /^\u00A0+$/.test(decodedText) &&
        decodedText.length % INDENT_NBSP_PER_LEVEL === 0;
      if (
        !trimmedText ||
        (!preserveInputOffsets &&
          !trimmedText.trim() &&
          !isInlineWhitespace &&
          !isIndentPrefix)
      ) {
        return;
      }

      if (pendingParagraphBreak && hasTextContent) {
        runs.push(createRunFromHtmlText('\n', styleState, fallbackStyle));
      }

      pendingParagraphBreak = false;
      hasTextContent = true;
      runs.push(createRunFromHtmlText(trimmedText, styleState, fallbackStyle));
      return;
    }

    const normalizedTag = token.toLowerCase();
    const isClosingTag = normalizedTag.startsWith('</');
    const tagName = normalizedTag
      .replace(/^<\/?\s*/, '')
      .replace(/\s.*$/, '')
      .replace(/\/?\s*>$/, '')
      .trim();

    if (!tagName) {
      return;
    }

    if (tagName === 'br') {
      runs.push(createRunFromHtmlText('\n', styleState, fallbackStyle));
      hasTextContent = true;
      pendingParagraphBreak = false;
      return;
    }

    // b/strong、i/em、u、s/strike/del：嵌套深度 ±1，钳制 ≥0 防御畸形标签。
    const depthField = TAG_TO_DEPTH_FIELD[tagName];
    if (depthField) {
      styleState[depthField] = Math.max(
        0,
        styleState[depthField] + (isClosingTag ? -1 : 1),
      );
      return;
    }

    if (tagName === 'a') {
      if (isClosingTag) {
        styleState.linkStack.pop();
      } else {
        const url = extractHref(token);
        const rawKey = token.match(
          /\bdata-rte-link-id\s*=\s*(["'])([^"']*)\1/i,
        )?.[2];
        const key = rawKey && decodeHtmlText(rawKey);
        const source = key ? links.get(key) : undefined;
        styleState.linkStack.push(
          source || key || url
            ? { ...source, ...(key ? { key } : {}), text: '', url }
            : undefined,
        );
      }

      return;
    }

    // 每个 span 都压栈，缺失的样式继承外层声明。
    if (tagName === 'span') {
      if (isClosingTag) {
        styleState.inlinePathStack.pop();
        styleState.fontSizeStack.pop();
        styleState.backgroundColorStack.pop();
        if (styleState.colorStack.length > 0) {
          styleState.colorStack.pop();
        }
      } else {
        const rawPath = token.match(
          /\bdata-rte-inline-path\s*=\s*(["'])([^"']*)\1/i,
        )?.[2];
        const path = rawPath && decodeHtmlText(rawPath);
        styleState.inlinePathStack.push(
          path
            ? path
                .split('/')
                .flatMap(key => (wrappers.has(key) ? [wrappers.get(key)!] : []))
            : styleState.inlinePathStack.at(-1),
        );
        // 检测 protected inline token：`<span data-variable="first_name">`
        const variableMatch = token.match(
          /\bdata-variable\s*=\s*(["'])([^"']*)\1/i,
        );
        if (variableMatch) {
          const tokenKey = decodeHtmlText(variableMatch[2]);
          // 标记为 protected token，下一个文本 token 会被创建为 protected run
          styleState.pendingProtectedToken = tokenKey;
        }

        const colorMatch = token.match(
          /\bstyle\s*=\s*(["'][^"']*["']|[^\s>]+)/i,
        );
        const styleText = colorMatch?.[1]?.replace(/^['"]|['"]$/g, '') ?? '';
        const sizeMatch = styleText.match(
          /(?:^|;)\s*font-size\s*:\s*(\d+(?:\.\d+)?)px\s*(?:;|$)/i,
        );
        const size = sizeMatch ? Number(sizeMatch[1]) : undefined;
        styleState.fontSizeStack.push(
          size !== undefined && Number.isFinite(size) && size > 0
            ? size
            : undefined,
        );
        const declarations = parseCssDeclarations(styleText);
        const colorValue = declarations.color;
        styleState.backgroundColorStack.push(declarations['background-color']);

        if (colorValue) {
          styleState.colorStack.push(colorValue);
        } else {
          // span 没带 color：占位压栈，闭标签时正常 pop
          // 维持栈平衡。
          styleState.colorStack.push('');
        }
      }

      return;
    }

    if (BLOCK_TAG_SET.has(tagName)) {
      if (isClosingTag) {
        pendingParagraphBreak = true;
      }
    }
  });

  const normalizedRuns = normalizeParsedRuns(runs, preserveInputOffsets);
  const rawText = normalizedRuns.map(run => run.text).join('');
  if (preserveInputOffsets)
    return { indent: 0, runs: normalizedRuns, text: rawText };

  // 反向解析前导 NBSP → indent 级别，并把 NBSP 从首 run 剥掉。
  // 仅首段携带 indent（与单 `<p>` 语义一致）。
  const { indent, text } = stripIndentPrefix(rawText);

  if (indent > 0 && normalizedRuns.length > 0) {
    const firstRun = normalizedRuns[0];
    const stripped = stripIndentPrefix(firstRun.text);

    firstRun.text = stripped.text;
    if (firstRun.link) {
      firstRun.link = { ...firstRun.link, text: firstRun.text };
    }
    if (!firstRun.text) {
      normalizedRuns.shift();
    }
  }

  return {
    indent,
    runs: normalizedRuns,
    text,
  };
}
