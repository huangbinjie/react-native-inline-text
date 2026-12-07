/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node-set paste HTML adapter.
 */
/**
 * paste/parser — Token[] → TopLevelNode[] 块级解析。
 *
 * 职责：
 * - `parseTokenRange`：递归解析 token 区间为 TopLevelNode[]（核心）
 * - `parseBlockTokens`：顶层入口（薄包装）
 * - `findClosingTag`：在 token 流中查找配对闭标签
 * - `nodesToBlocks`：TopLevelNode[] → EditorBlock[]
 */
import { createTextBlock } from "../textBlockFactory";
import type { EditorTextHeadingTag } from "../types";

import type {
  EditorBlock,
  EditorTextRun,
  EditorTextStyle,
} from '../../../editor/edit/types';
import {
  createImageBlock,
  createVideoBlock,
} from '../../media/mediaBlockFactory';
import {
  applyInlineTag,
  collectInlineRuns,
  createInlineState,
  pushRunFromState,
  pushTextFromState,
} from './inline';
import { extractAttr, isHeadingTag } from './tokenizer';
import type { Token, TopLevelNode } from './types';

// ---------------------------------------------------------------------------
// findClosingTag
// ---------------------------------------------------------------------------

/** 在 tokens 流中从 start+1 开始查找匹配 name 的闭标签位置（含闭标签，返回 index+1）。 */
function findClosingTag(tokens: Token[], start: number, name: string): number {
  let depth = 1;
  let j = start + 1;

  while (j < tokens.length) {
    const t = tokens[j];

    if (t.kind === 'tag' && t.name === name) {
      depth += t.closing ? -1 : 1;
      if (depth === 0) {
        return j + 1;
      }
    }
    j++;
  }
  return tokens.length;
}

// ---------------------------------------------------------------------------
// parseTokenRange — 递归核心
// ---------------------------------------------------------------------------

function parseHtmlListTokens(
  tokens: Token[],
  start: number,
  end: number,
  listType: 'bullet' | 'number',
  listLevel: number,
  fallbackStyle: EditorTextStyle,
): TopLevelNode[] {
  const nodes: TopLevelNode[] = [];
  let index = start;

  while (index < end) {
    const token = tokens[index];
    if (!(token.kind === 'tag' && token.name === 'li' && !token.closing)) {
      index++;
      continue;
    }

    const itemEnd = Math.min(findClosingTag(tokens, index, 'li'), end);
    const itemRuns: EditorTextRun[] = [];
    const nestedNodes: TopLevelNode[] = [];
    const inlineState = createInlineState();
    let cursor = index + 1;

    while (cursor < itemEnd - 1) {
      const current = tokens[cursor];

      if (current.kind === 'text') {
        pushTextFromState(inlineState, current.raw, fallbackStyle, itemRuns);
        cursor++;
        continue;
      }

      if (
        !current.closing &&
        (current.name === 'ul' || current.name === 'ol')
      ) {
        const nestedEnd = Math.min(
          findClosingTag(tokens, cursor, current.name),
          itemEnd,
        );
        nestedNodes.push(
          ...parseHtmlListTokens(
            tokens,
            cursor + 1,
            nestedEnd - 1,
            current.name === 'ol' ? 'number' : 'bullet',
            listLevel + 1,
            fallbackStyle,
          ),
        );
        cursor = nestedEnd;
        continue;
      }

      // HTML list 的 `<br>` 以及嵌套 list 前后的换行是结构标记，不应变成
      // 编辑 block 正文中的额外空行。
      if (
        current.name === 'br' ||
        current.name === 'linebreak' ||
        current.name === 'break'
      ) {
        cursor++;
        continue;
      }

      applyInlineTag(inlineState, current);
      cursor++;
    }

    if (itemRuns.length > 0 || nestedNodes.length === 0) {
      nodes.push({
        heading: null,
        kind: 'text',
        listLevel,
        listType,
        runs: itemRuns,
      });
    }
    nodes.push(...nestedNodes);
    index = itemEnd;
  }

  return nodes;
}

/**
 * 解析 tokens 的某个区间 `[start, end)` 为 TopLevelNode[]。
 *
 * 用作 `parseBlockTokens` 的递归辅助：顶层调用传入整个流（`end=tokens.length`），
 * `<div>` 等容器分支递归调用本函数处理其内部区间。这样 div 内部的 `<h1>`、`<p>`、
 * `<ul>`、嵌套 `<div>` 等都会被正确切分为子节点（旧实现把整个 div 内部 inline 拍平，
 * 导致 heading/list 等子块级信息丢失）。
 *
 * 与 `collectInlineRuns` 区别：本函数产出**块级 TopLevelNode[]**（heading/p/li/ul/...），
 * `collectInlineRuns` 产出**纯 inline runs**（无块级边界）。
 */
function parseTokenRange(
  tokens: Token[],
  start: number,
  end: number,
  fallbackStyle: EditorTextStyle,
): TopLevelNode[] {
  const nodes: TopLevelNode[] = [];
  let i = start;

  // 当前累积的"无块包裹" inline runs——例如顶层裸文本或 `hello <b>world</b>`。
  // 遇到块级 tag 或结束时打包为一个 text node。
  //
  // 顶层 inline 路径**由主循环自己**维护 state（见末尾 inline 装饰 tag 分支）：
  // 每个 text token 用当前 state 派生 run，inline 装饰 tag 直接更新 state。
  // 这样不会重复消费 token（旧实现用嵌套调用 + 外层只 i++ →
  // 同一段 text 被解析多次，内容指数级重复）。
  const topLevelState = createInlineState();
  let pendingRuns: EditorTextRun[] = [];
  let pendingHeading: EditorTextHeadingTag | null = null;
  let pendingListType: 'bullet' | 'number' | null = null;

  const flushPending = () => {
    if (!pendingRuns.length) {
      return;
    }
    // 跳过纯 \n 空行
    if (pendingRuns.every(r => !r.text || r.text === '\n')) {
      pendingRuns = [];
      pendingHeading = null;
      pendingListType = null;
      return;
    }
    nodes.push({
      kind: 'text',
      heading: pendingHeading,
      listType: pendingListType,
      runs: pendingRuns,
    });
    pendingRuns = [];
    pendingHeading = null;
    pendingListType = null;
  };

  while (i < end) {
    const token = tokens[i];

    // 文本 token：在 pending 上下文里用当前 state 派生 run
    if (token.kind === 'text') {
      pushTextFromState(topLevelState, token.raw, fallbackStyle, pendingRuns);
      i++;
      continue;
    }

    const { name, attrs, closing } = token;

    // <img>：自己一个块，flush 之前的 pending
    if (name === 'img' && !closing) {
      const src = extractAttr(attrs, 'src');

      if (src && src !== 'data:image' && src.length > 0) {
        flushPending();
        const widthStr = extractAttr(attrs, 'width');
        const heightStr = extractAttr(attrs, 'height');

        nodes.push({
          kind: 'image',
          src,
          height: heightStr ? Number(heightStr) : undefined,
          width: widthStr ? Number(widthStr) : undefined,
        });
      }
      i++;
      continue;
    }

    // <video>：先看 poster / src
    if (name === 'video' && !closing) {
      const src =
        extractAttr(attrs, 'src') ||
        extractAttr(attrs, 'poster') ||
        extractAttr(attrs, 'data-src');

      if (src) {
        flushPending();
        nodes.push({ kind: 'video', src });
      }

      // video inner 内容（<source> 等）跳过直到 </video>
      const videoEnd = findClosingTag(tokens, i, 'video');
      i = videoEnd;
      continue;
    }

    // <source>：单独出现时归到上一个 video（暂不支持）
    if (name === 'source') {
      i++;
      continue;
    }

    // heading tag：开启新 pending
    if (isHeadingTag(name) && !closing) {
      flushPending();
      pendingHeading = name;
      // heading 内部只是 inline 拍平（无子块级），用 collectInlineRuns 到对应闭标签
      const { consumed, runs } = collectInlineRuns(
        tokens,
        i + 1,
        end,
        fallbackStyle,
        (n, c) => n === name && c,
      );
      pendingRuns = runs;
      flushPending();
      i += 1 + consumed;
      continue;
    }
    if (isHeadingTag(name) && closing) {
      // stray closing tag，跳过
      i++;
      continue;
    }

    // <p>: 普通 block，累积 inline 直到 </p>
    if (name === 'p' && !closing) {
      flushPending();
      const { consumed, runs } = collectInlineRuns(
        tokens,
        i + 1,
        end,
        fallbackStyle,
        (n, c) => n === 'p' && c,
      );
      pendingRuns = runs;
      pendingHeading = null;
      pendingListType = null;
      flushPending();
      i += 1 + consumed;
      continue;
    }
    if (name === 'p' && closing) {
      i++;
      continue;
    }

    // <div>: **递归**处理内部区间
    //
    // div 是天然 wrapper：浏览器/邮件/Word 等常常用 `<div>` 包 `<h2>`、`<p>`、`<ul>`
    // 或者嵌套 `<div>`。旧实现把整个 div 内部当 inline run 拍平，丢失所有内层块级
    // 结构（最常见的回归：从 wiki 复制的标题 + 列表，标题在 div 包装下被吞）。
    //
    // 现在的做法：找到与开 div 配对的 `</div>`，对内部 token 区间递归调用
    // parseTokenRange，把子节点直接拼接到当前 nodes 列表。
    if (name === 'div' && !closing) {
      flushPending();
      const divEnd = findClosingTag(tokens, i, 'div'); // 返回闭标签之后位置
      // findClosingTag 从 start+1 找，返回闭标签 index+1；内部区间为 [i+1, divEnd-1)
      const innerEnd = divEnd - 1; // 跳过闭 </div> token
      const innerNodes = parseTokenRange(
        tokens,
        i + 1,
        innerEnd,
        fallbackStyle,
      );
      nodes.push(...innerNodes);
      i = divEnd;
      continue;
    }
    if (name === 'div' && closing) {
      // stray closing div（递归调用应该已经被 divEnd 跳过，这里兜底跳过）
      i++;
      continue;
    }

    // <ul>/<ol>: 列表 — 每个 <li> 是一个 listType + listLevel 标记的 text block。
    // 嵌套 ul/ol 递归展开为连续 editor blocks，保存时再恢复为 list indent/树结构。
    if ((name === 'ul' || name === 'ol') && !closing) {
      flushPending();
      const listType: 'bullet' | 'number' = name === 'ul' ? 'bullet' : 'number';
      const listEnd = findClosingTag(tokens, i, name);
      nodes.push(
        ...parseHtmlListTokens(
          tokens,
          i + 1,
          listEnd - 1,
          listType,
          0,
          fallbackStyle,
        ),
      );
      i = listEnd;
      continue;
    }

    // <blockquote>: 整体作为一个 blockQuote 的 text block（拍平，当前 phase）
    if (name === 'blockquote' && !closing) {
      flushPending();
      const bqEnd = findClosingTag(tokens, i, name);
      // 块内可能含多段，但当前策略：拍平为单个 quote 块
      const { runs } = collectInlineRuns(
        tokens,
        i + 1,
        bqEnd,
        fallbackStyle,
        () => false, // 不在内部停止（走到 end index）
      );
      if (runs.length) {
        nodes.push({
          kind: 'text',
          heading: null,
          listType: null,
          runs,
        });
      }
      i = bqEnd;
      continue;
    }

    // <br>: 顶层行内换行，用当前 state 产生 run
    if (name === 'br') {
      pushRunFromState(topLevelState, '\n', fallbackStyle, pendingRuns);
      i++;
      continue;
    }

    // 其他 inline 装饰 tag（<b>/<i>/<a>/<span>/...）：
    // 主循环**自己**更新 state，不嵌套调用 collectInlineRuns。
    // 这样 token 只会被消费一次，避免顶层裸 `<a>` / `<span>` 等内容被重复解析。
    applyInlineTag(topLevelState, token);
    i++;
  }

  flushPending();
  return nodes;
}

// ---------------------------------------------------------------------------
// parseBlockTokens — 顶层入口
// ---------------------------------------------------------------------------

/**
 * 从 tokens 流逐 token 解析为 TopLevelNode 列表（顶层入口）。
 *
 * 不保留嵌套结构细节（例如 list 内嵌套段落），简单策略是 inline 内容拍平，
 * 以 `<p>/<h1..6>/<li>` 等块级开/闭作为节点边界。`<div>` 会递归调用解析，保留
 * 其内部的 heading/list/paragraph 等子块级结构。
 */
export function parseBlockTokens(
  tokens: Token[],
  fallbackStyle: EditorTextStyle,
): TopLevelNode[] {
  return parseTokenRange(tokens, 0, tokens.length, fallbackStyle);
}

// ---------------------------------------------------------------------------
// nodesToBlocks — TopLevelNode[] → EditorBlock[]
// ---------------------------------------------------------------------------

/**
 * 把语义节点转成 builder.ts 工厂可消费的 block。
 *
 * - text → createTextBlock，runs 自带 inline state。
 * - image → createImageBlock(src)。
 * - video → createVideoBlock(src)（视频暂未接入上传链路，会作为 placeholder 落地）。
 */
export function nodesToBlocks(
  nodes: TopLevelNode[],
  fallbackStyle: EditorTextStyle,
): EditorBlock<unknown>[] {
  // 合并连续的相同 listType 块为同 listType 的多块（builder 已经支持 listType prop）。
  return nodes.map(node => {
    if (node.kind === 'image') {
      return createImageBlock(node.src, '', {
        baseHeight: node.height,
        baseWidth: node.width,
        dirty: true, // 强制 dirty：src 可能是 dataURI/blob URI，需要上传后替换
        position: 'center',
        width: '100%',
      });
    }

    if (node.kind === 'video') {
      return createVideoBlock(node.src, '', {
        dirty: true,
        position: 'center',
        width: '100%',
      });
    }

    // text node
    const text = node.runs.map(r => r.text).join('');

    return createTextBlock(text, fallbackStyle, {
      blockQuote: false, // blockQuote 路径暂不在 paste 流直接产出（视觉差异较大，留 phase 2）
      dirty: true,
      heading: node.heading,
      link: null,
      listLevel: node.listLevel,
      listType: node.listType,
      runs: node.runs,
    });
  });
}
