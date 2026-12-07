/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Paragraph, heading, quote and list document decoding.
 */
import { isNumber, isString } from 'es-toolkit';

import { createTextBlock } from "./textBlockFactory";
import type { EditorTextHeadingTag } from "./types";

import {
  type WidgetRegistry,
  createWidgetBlockId,
  decodeBlock,
} from '../../editor/core/registry/WidgetRegistry';
import { decodeInlineText as decodeRuns } from '../../editor/core/text/inlineTextCodec';
import { hasNativeInlineChildren } from '../../editor/core/text/inlineTextNodes';
import type { EditorBlock, EditorTextRun } from '../../editor/edit/types';
import type { RichTextNode } from '../../editor/types';
import { generateId } from '../../editor/utils/random';
import { normalizeMediaNode } from '../media/mediaData';
import { inheritParagraphDecoratorPosition } from '../shared/rteNodePosition';
import { decodeLinkedImage } from '../structure/link/linkedImageData';
import { singleParagraphChild } from './textContainer';
import { inferTextStyleFromNode } from './textNodeStyles';

function inferHeadingTagFromNode(
  node: RichTextNode,
): EditorTextHeadingTag | null {
  const tag = isString(node.tag) ? node.tag.toLowerCase() : '';
  const type = (node.type ?? '').toLowerCase();

  if (
    type === 'heading' ||
    type === 'extended-heading' ||
    /^h[1-6]$/.test(tag)
  ) {
    // `extended-heading` 节点带 `tag: "h1".."h6"`；若缺失则默认 h2
    // （与 inferTextStyleFromNode 的 HEADING_TEXT_STYLE_MAP fallback 一致）。
    const matched = /^h([1-6])$/.exec(tag);
    if (matched) {
      return `h${matched[1]}` as EditorTextHeadingTag;
    }
    return 'h2';
  }

  return null;
}

/** runs 纯文本拼接（去尾部空白），用于空块判定与 block 文本初始化。 */
function joinRunText(runs: EditorTextRun[]): string {
  return runs
    .map(run => run.text)
    .join('')
    .trimEnd();
}

function createTextBlocksFromNode(
  node: RichTextNode,
  registry: WidgetRegistry,
) {
  const runs = decodeRuns(node, registry);
  const text = joinRunText(runs);

  return [
    createTextBlock(text, inferTextStyleFromNode(node), {
      heading: inferHeadingTagFromNode(node),
      runs,
      sourceNode: node,
    }),
  ] satisfies EditorBlock[];
}

/**
 * list 节点的单个 extended-listitem 子节点 → 1 个 text block。
 *
 * - listitem 内的 inline children 通过 createTextRunsFromRichTextNode
 *   展平为 runs；
 * - 该 block 带 listType（'bullet'/'number'），后续 serializer 把连续同类型块
 *   合并回 list 节点；
 * - sourceNode 设为 listitem 节点本身（保留 indent / textStyle 等元数据），
 *   以便 round-trip 不丢字段；
 * - listitem 内若嵌了 heading-style children（极少见），统一作为普通段处理：
 *   listitem 与 heading 在 serializer 中互斥丢 tag。
 *
 * 空 listitem（如用户刚按 Enter 还没输入）也保留为空 block（带 listType），
 * 让用户能在里面继续编辑 —— 与 web 一致。
 */
function createTextRunsFromListitemNode(
  item: RichTextNode,
  registry: WidgetRegistry,
) {
  // `linebreak` 和子 list 是 Lexical 的结构标记，不是当前 listitem 的正文。
  // 直接把整个 item 交给 createTextRunsFromRichTextNode 会把嵌套列表正文吞进父项。
  const ownChildren = (item.children ?? []).filter(child => {
    const type = (child.type ?? '').toLowerCase();
    return (
      type !== 'list' &&
      type !== 'linebreak' &&
      type !== 'break' &&
      type !== 'br'
    );
  });

  return decodeRuns({ ...item, children: ownChildren }, registry);
}

function getListItemLevel(item: RichTextNode, parentLevel: number) {
  const explicitLevel =
    isNumber(item.indent) && Number.isFinite(item.indent)
      ? Math.max(0, Math.floor(item.indent))
      : parentLevel + 1;

  return Math.max(parentLevel + 1, explicitLevel);
}

function getNestedListChildren(item: RichTextNode) {
  return (item.children ?? []).filter(
    child => (child.type ?? '').toLowerCase() === 'list',
  );
}

function createTextBlockFromListitemNode(
  item: RichTextNode,
  listType: 'bullet' | 'number',
  listLevel: number,
  listHost = false,
  registry: WidgetRegistry,
): EditorBlock[] {
  const runs = createTextRunsFromListitemNode(item, registry);
  const text = joinRunText(runs);

  return [
    createTextBlock(text, inferTextStyleFromNode(item), {
      listLevel,
      listHost,
      listType,
      runs,
      sourceNode: item,
    }),
  ] satisfies EditorBlock[];
}

function createTextBlocksFromListNode(
  list: RichTextNode,
  registry: WidgetRegistry,
  parentLevel = -1,
): EditorBlock[] {
  const listType: 'bullet' | 'number' =
    list.listType === 'number' || list.tag === 'ol' ? 'number' : 'bullet';

  return (list.children ?? []).flatMap(item => {
    const nestedLists = getNestedListChildren(item);
    const listLevel = getListItemLevel(item, parentLevel);
    const ownRuns = createTextRunsFromListitemNode(item, registry);
    const ownText = joinRunText(ownRuns);
    const ownBlock = createTextBlockFromListitemNode(
      item,
      listType,
      listLevel,
      nestedLists.length > 0 && ownText.length === 0,
      registry,
    );

    return [
      ...ownBlock,
      ...nestedLists.flatMap(childList =>
        createTextBlocksFromListNode(childList, registry, listLevel),
      ),
    ];
  });
}

/**
 * quote (extended-quote) 节点 → 1 个 blockQuote=true 的 text block。
 *
 * - quote 内 children 通过 createTextRunsFromRichTextNode 展平为 runs；
 * - 设 blockQuote=true（serializer 后续输出为 extended-quote，round-trip 保真）；
 * - quote 与 heading/list 互斥（serializer 强制清空这两字段）；
 * - sourceNode 设为 quote 节点本身（保留 style/textStyle 元数据）。
 *
 * 空 quote 节点（无 children 或纯空白）保留为空 block（带 blockQuote），与 web 一致。
 */
function createTextBlocksFromQuoteNode(
  node: RichTextNode,
  registry: WidgetRegistry,
): EditorBlock[] {
  const runs = decodeRuns(node, registry);
  const text = runs
    .map(run => run.text)
    .join('')
    .trimEnd();

  return [
    createTextBlock(text, inferTextStyleFromNode(node), {
      blockQuote: true,
      runs,
      sourceNode: node,
    }),
  ] satisfies EditorBlock[];
}

export function decodeTextBlocks(
  node: RichTextNode,
  registry: WidgetRegistry,
): EditorBlock[] {
  if (node.type === 'list') return createTextBlocksFromListNode(node, registry);
  if (node.type === 'quote' || node.type === 'extended-quote')
    return createTextBlocksFromQuoteNode(node, registry);
  if (node.type === 'paragraph' || node.type === 'katana-paragraph') {
    const child = singleParagraphChild(node);
    const widgetKey =
      child && registry.getByWireType(child.type ?? '', child)?.key;
    if (child?.type === 'link' && widgetKey === 'image') {
      return [
        {
          id: createWidgetBlockId(),
          widgetKey,
          data: decodeLinkedImage(child, node.format),
        },
      ];
    }
    if (child && widgetKey === 'image') {
      // Legacy Post HTML could wrap a standalone image in a paragraph.
      // Project it as a media block just as the Post save boundary does.
      const image = child.type === 'media' ? normalizeMediaNode(child) : child;
      return [
        decodeBlock(
          inheritParagraphDecoratorPosition(image, node.format),
          registry,
        ),
      ];
    }
  }
  if (!hasNativeInlineChildren(node, registry))
    return [
      {
        id: `text-container-${generateId()}`,
        widgetKey: 'text-container',
        data: { sourceNode: node },
      },
    ];
  return createTextBlocksFromNode(node, registry);
}
