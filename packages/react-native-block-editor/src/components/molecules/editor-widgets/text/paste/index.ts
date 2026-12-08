/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node-set paste HTML adapter.
 */
/**
 * paste/index — paste HTML 解析器公开入口。
 *
 * 把粘贴板 HTML 解析为 EditorBlock[]，供 `useEditorPaste` hook 消费。
 *
 * ## 设计目标
 *
 * 粘贴来源（浏览器、邮件、Word、Notion 等）输出的是任意 HTML，需要被识别为
 * 编辑器内部的 block 结构：
 * - 文本片段（含 BIUS / color / link inline 装饰）→ `EditorTextBlock`
 * - 段落级 heading（`<h1>`..`<h6>`）→ `EditorTextBlock` 带 heading 字段
 * - 列表（`<ul>/<ol>` 内 `<li>` 序列）→ 连续 `EditorTextBlock` 带 listType
 *   （**渲染**仍由 React 自实现 marker 承担，与 typing/Enter 切换 list 同源）
 *
 * 输出顺序与 HTML 出现顺序一致；多块返回前由调用方决定如何插入（通常用
 * `insertBlocksAtCurrentLocation` 在 selection 处 split + 一次性原子插入）。
 *
 * ## 与 `parseEnrichedHtmlToTextBlock` 的差异
 *
 * - `parseEnrichedHtmlToTextBlock`：**单块** native EnrichedInput onChangeHtml
 *   回流解析，假设输入是单个 `<p>/<h1>/<blockquote>`。
 * - `parsePasteHtmlToBlocks`：**多块** 粘贴流，可包含 `<ul>` / 多段落。
 *
 * ## 上层语义
 *
 * 此 parser 是纯函数，**不**调任何 native 命令；只产出 `EditorBlock[]`，
 * 由 `useEditorPaste` hook 决定如何 dispatch（inline 白名单走原生 replace、
 * 跨块走 `insertBlocksAtCurrentLocation`）。
 */
import { createTextBlock } from "../textBlockFactory";
import type { EditorTextBlock } from "../types";

import type { EditorBlock, EditorTextStyle } from "../../../editor/edit/types";
import { nodesToBlocks, parseBlockTokens } from "./parser";
import { decodeHtmlEntities, tokenizeHtml } from "./tokenizer";
import type { Token } from "./types";

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "param",
  "source",
  "track",
  "wbr",
]);

export interface ParsePasteHtmlOptions {
  /** Return a host-owned block for an opening HTML element. */
  parseEmbeddedElement?: (
    tag: string,
    attributes: string
  ) => EditorBlock | undefined;
}

// ---------------------------------------------------------------------------
// 公开入口
// ---------------------------------------------------------------------------

/**
 * 粘贴 HTML 解析结果。
 */
export interface ParsePasteHtmlResult {
  /**
   * 是否只包含**一个** text block 而**没有** image / video / 多段 / list / heading。
   *
   * - true：纯 inline 白名单内容，调用方可以直接让 native `replaceTextWithHtml`
   *   把原始 HTML 插入选区，caret 行为最佳，性能最优。
   * - false：含跨块内容，必须走 `insertBlocksAtCurrentLocation` 拆块插入。
   */
  isInlineOnly: boolean;

  /**
   * 解析得到的 block 列表（保持顺序，调用方按 position 顺序插入）。
   */
  blocks: EditorBlock<unknown>[];

  /**
   * Generic paste adapter contract; the default text adapter never emits media.
   */
  hasMedia: boolean;
}

/**
 * 把粘贴板原始 HTML 解析为 EditorBlock[]。
 *
 * 输入示例:
 *   `<p>hello <b>world</b></p><img src="..."/><ul><li>a</li><li>b</li></ul>`
 *
 * 输出: 多块 block 数组，调用方按需插入。
 */
export function parsePasteHtmlToBlocks(
  rawHtml: string,
  fallbackStyle: EditorTextStyle,
  options?: ParsePasteHtmlOptions
): ParsePasteHtmlResult {
  if (!rawHtml || !rawHtml.trim()) {
    return { blocks: [], hasMedia: false, isInlineOnly: true };
  }

  // 去除常见的外层 envelope：<html>/<body>、Apple pasteboard 的 <!--StartFragment-->
  const cleaned = rawHtml
    .replace(/<!--[^>]*-->/g, "")
    .replace(/<\/?html[^>]*>/gi, "")
    .replace(/<\/?body[^>]*>/gi, "")
    .replace(/<\/?head[^>]*>/gi, "")
    .replace(/<meta[^>]*>/gi, "")
    .trim();

  // 完全不含 '<' → 视为纯文本，直接包装为单 text block
  if (!cleaned.includes("<")) {
    const text = decodeHtmlEntities(cleaned);
    return {
      blocks: [createTextBlock(text, fallbackStyle, { dirty: true })],
      hasMedia: false,
      isInlineOnly: true,
    };
  }

  const tokens = tokenizeHtml(cleaned);
  let blocks: EditorBlock<unknown>[];
  let hasMedia = false;
  if (options?.parseEmbeddedElement) {
    blocks = [];
    // Reopen wrappers around each text fragment so inline styles and list/heading
    // semantics survive an embedded block, including inside paragraphs.
    const wrappers: Extract<Token, { kind: "tag" }>[] = [];
    let pending: typeof tokens = [];
    const flushText = () => {
      const closing = [...wrappers].reverse().map((token) => ({
        ...token,
        closing: true,
      }));
      const textBlocks = nodesToBlocks(
        parseBlockTokens([...pending, ...closing], fallbackStyle),
        fallbackStyle
      );
      blocks.push(
        ...textBlocks.filter((block) =>
          (block as EditorTextBlock).data.runs.some(
            (run) => run.text.length > 0
          )
        )
      );
      pending = [...wrappers];
    };
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index];
      if (token.kind === "tag" && !token.closing) {
        const embedded = options.parseEmbeddedElement(token.name, token.attrs);
        if (embedded) {
          flushText();
          blocks.push(embedded);
          hasMedia = true;
          // A host block replaces the whole element, including fallback content.
          if (!/\/\s*>$/.test(token.raw) && !VOID_HTML_TAGS.has(token.name)) {
            let depth = 1;
            while (++index < tokens.length) {
              const next = tokens[index];
              if (next.kind === "tag" && next.name === token.name) {
                depth += next.closing ? -1 : 1;
                if (depth === 0) break;
              }
            }
          }
          continue;
        }
      }
      pending.push(token);
      if (token.kind !== "tag") continue;
      if (token.closing) {
        for (let match = wrappers.length - 1; match >= 0; match--) {
          if (wrappers[match].name === token.name) {
            wrappers.splice(match);
            break;
          }
        }
      } else if (
        !/\/\s*>$/.test(token.raw) &&
        !VOID_HTML_TAGS.has(token.name)
      ) {
        wrappers.push(token);
      }
    }
    if (hasMedia) flushText();
    else {
      blocks = nodesToBlocks(
        parseBlockTokens(tokens, fallbackStyle),
        fallbackStyle
      );
    }
  } else {
    blocks = nodesToBlocks(
      parseBlockTokens(tokens, fallbackStyle),
      fallbackStyle
    );
  }

  const isInlineOnly =
    !hasMedia &&
    blocks.length === 1 &&
    blocks[0].widgetKey === "text" &&
    (blocks[0] as EditorTextBlock).data.heading == null &&
    (blocks[0] as EditorTextBlock).data.listType == null;

  return { blocks, hasMedia, isInlineOnly };
}

// ---------------------------------------------------------------------------
// 兼容：纯文本 fallback
// ---------------------------------------------------------------------------

/**
 * Fallback:把完全无法解析的 HTML 当作纯文本处理（保留整段字面）。
 *
 * 目前 `parsePasteHtmlToBlocks` 内部已经做纯文本兜底，但 export 出来方便
 * 上层在 catch 路径显式降级。
 */
export function fallbackPlainTextToBlock(
  text: string,
  fallbackStyle: EditorTextStyle
): EditorBlock<unknown> {
  const decoded = decodeHtmlEntities(text);
  return createTextBlock(decoded, fallbackStyle, { dirty: true });
}
