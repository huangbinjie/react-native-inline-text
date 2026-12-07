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
 * - 图片（`<img src="..">`）→ `EditorImageBlock`
 * - 视频（`<video src="..">`）→ `EditorVideoBlock`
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
 * - `parsePasteHtmlToBlocks`：**多块** 粘贴流，可包含 `<img>` / `<ul>` / 多段落。
 *
 * ## 上层语义
 *
 * 此 parser 是纯函数，**不**调任何 native 命令；只产出 `EditorBlock[]`，
 * 由 `useEditorPaste` hook 决定如何 dispatch（inline 白名单走原生 replace、
 * 跨块走 `insertBlocksAtCurrentLocation`）。
 */
import { createTextBlock } from "../textBlockFactory";
import type { EditorTextBlock } from "../types";

import type { EditorBlock, EditorTextStyle } from '../../../editor/edit/types';
import { nodesToBlocks, parseBlockTokens } from './parser';
import { decodeHtmlEntities, tokenizeHtml } from './tokenizer';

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
   * 是否包含需要上传的 media block（image / video）。dataURI/blob URI 必须
   * 异步上传完毕才能 round-trip 持久化。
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
): ParsePasteHtmlResult {
  if (!rawHtml || !rawHtml.trim()) {
    return { blocks: [], hasMedia: false, isInlineOnly: true };
  }

  // 去除常见的外层 envelope：<html>/<body>、Apple pasteboard 的 <!--StartFragment-->
  const cleaned = rawHtml
    .replace(/<!--[^>]*-->/g, '')
    .replace(/<\/?html[^>]*>/gi, '')
    .replace(/<\/?body[^>]*>/gi, '')
    .replace(/<\/?head[^>]*>/gi, '')
    .replace(/<meta[^>]*>/gi, '')
    .trim();

  // 完全不含 '<' → 视为纯文本，直接包装为单 text block
  if (!cleaned.includes('<')) {
    const text = decodeHtmlEntities(cleaned);
    return {
      blocks: [createTextBlock(text, fallbackStyle, { dirty: true })],
      hasMedia: false,
      isInlineOnly: true,
    };
  }

  const tokens = tokenizeHtml(cleaned);
  const nodes = parseBlockTokens(tokens, fallbackStyle);
  const blocks = nodesToBlocks(nodes, fallbackStyle);

  const hasMedia = blocks.some(
    b => b.widgetKey === 'image' || b.widgetKey === 'video',
  );

  const isInlineOnly =
    blocks.length === 1 &&
    blocks[0].widgetKey === 'text' &&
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
  fallbackStyle: EditorTextStyle,
): EditorBlock<unknown> {
  const decoded = decodeHtmlEntities(text);
  return createTextBlock(decoded, fallbackStyle, { dirty: true });
}
