/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description List tree encoding and nested list metadata.
 */
import { isNumber } from 'es-toolkit';

import type { EditorTextBlock } from "./types";

import type { WidgetRegistry } from '../../editor/core/registry/WidgetRegistry';
import type { RichTextNode } from '../../editor/types';
import { buildTextParagraphNodes } from './paragraphEncoding';

function getEditorListLevel(block: EditorTextBlock) {
  const level = block.data.listLevel ?? block.data.sourceNode?.indent ?? 0;

  return isNumber(level) && Number.isFinite(level)
    ? Math.max(0, Math.floor(level))
    : 0;
}

/**
 * 把一组**连续的、listType 相同**的 text block 序列化为单个 `list` 节点 +
 * 多个 `extended-listitem` 子节点。结构与 web Lexical 输出一致：
 *
 * ```json
 * {
 *   "type": "list", "listType": "number", "tag": "ol", "start": 1, "indent": 0,
 *   "children": [
 *     { "type": "extended-listitem", "value": 1, "indent": 0,
 *       "children": [{ ...inline }] }
 *   ]
 * }
 * ```
 *
 * 每个 listitem 的 inline children 由该 block 的 runs（`buildTextParagraphNodes`）
 * 提供。listitem 自身**不**带 heading tag（heading 与 list 互斥）。
 */
function buildListRichTextNode(
  blocks: ReadonlyArray<EditorTextBlock>,
  registry?: WidgetRegistry,
): RichTextNode {
  const isNumberedList = blocks[0]?.data.listType === 'number';
  const listType = isNumberedList ? 'number' : 'bullet';
  const tag = isNumberedList ? 'ol' : 'ul';
  const listSourceNode = (blocks[0]?.data.sourceNode ?? {}) as RichTextNode;
  const valuesByLevel = new Map<number, number>();

  const items: RichTextNode[] = blocks.map(block => {
    const innerSourceNode = block.data.sourceNode
      ? { ...block.data.sourceNode, indent: undefined }
      : undefined;
    const innerNodes = buildTextParagraphNodes(
      {
        ...block,
        data: {
          ...block.data,
          // listitem 内不应保留 heading/listType 字段对应的容器 tag:
          // serializer 看 heading 输出 h1/h2/h4, listitem 内若带 heading 会变成
          // `<h1>a</h1><h1>b</h1>` 多段, 与 listitem 单段语义冲突. 强制清空.
          heading: null,
          listHost: undefined,
          // listitem 的 align 不应写到 inner katana-paragraph.style: Web Lexical
          // 不读 inner paragraph.style.text-align, 只读外层 listitem.format
          // (Lexical ElementFormat)。这里强制 inner paragraph 不带 align
          // (buildTextParagraphNodes 把 align 字段系列化为 paragraph style, 所以
          // 用 align='left' 让它输出 `text-align: left`, 与 Web 默认一致)。
          // align 字段本身会被下面 `format` 字段单独输出。
          style: { ...block.data.style, align: 'left' },
          listLevel: undefined,
          listType: null,
          sourceNode: innerSourceNode,
        },
      },
      registry,
    );
    const itemSourceNode = (block.data.sourceNode ?? {}) as RichTextNode;
    const itemLevel = getEditorListLevel(block);
    const itemValue = (valuesByLevel.get(itemLevel) ?? 0) + 1;
    valuesByLevel.set(itemLevel, itemValue);

    // Web Lexical 把 listitem 的 align 写在 `extended-listitem.format` 字段
    // (Lexical 的 ElementFormat align 语义), 不在 inner katana-paragraph.style。
    // {"type":"extended-listitem","format":"center"} 表示该 listitem 居中。
    // 对齐到 Web, Web 才能正确解析。原值 '' (左对齐) 也要输出, 与 Web round-trip 一致。
    const listItemAlign = block.data.style.align ?? 'left';

    return {
      children: innerNodes,
      direction: null,
      format: listItemAlign,
      indent: itemLevel,
      style: '',
      textStyle: itemSourceNode.textStyle ?? '',
      type: 'extended-listitem',
      value: itemValue,
      version: 1,
    } satisfies RichTextNode;
  });

  return {
    ...listSourceNode,
    children: items,
    direction: null,
    format: '',
    indent: 0,
    listType,
    start: 1,
    tag,
    textFormat: undefined as unknown as undefined,
    textStyle: '',
    type: 'list',
    version: 1,
  };
}

type ListTreeContainer = {
  items: ListTreeItem[];
  listType: 'bullet' | 'number';
  sourceNode?: RichTextNode;
};

type ListTreeItem = {
  block: EditorTextBlock;
  children: ListTreeContainer[];
  level: number;
};

function buildListTree(blocks: ReadonlyArray<EditorTextBlock>) {
  const roots: ListTreeContainer[] = [];
  const stack: Array<{ container: ListTreeContainer; level: number }> = [];

  for (const block of blocks) {
    const listType = block.data.listType === 'number' ? 'number' : 'bullet';
    let level = getEditorListLevel(block);

    if (stack.length === 0) {
      level = 0;
    } else {
      level = Math.min(level, stack.at(-1)!.level + 1);
    }

    while (stack.length > 0 && stack.at(-1)!.level > level) {
      stack.pop();
    }

    const sameLevel = stack.at(-1);
    const sameLevelLastItem = sameLevel?.container.items.at(-1);
    let container =
      sameLevel?.level === level && sameLevel.container.listType === listType
        ? sameLevel.container
        : undefined;

    // 同一类型的列表可以直接使用 Web 的 flat `listitem.indent` 形态，
    // 不必为了层级变化额外创建子 list。
    if (
      !container &&
      sameLevel?.container.listType === listType &&
      !(
        sameLevelLastItem?.block.data.listHost === true &&
        level > sameLevel.level
      )
    ) {
      container = sameLevel.container;
      stack.push({ container, level });
    }

    if (!container) {
      while (stack.length > 0 && stack.at(-1)!.level >= level) {
        stack.pop();
      }

      container = {
        items: [],
        listType,
        sourceNode: block.data.sourceNode,
      };
      const parent = stack.at(-1)?.container.items.at(-1);

      if (parent) {
        parent.children.push(container);
      } else {
        roots.push(container);
      }

      stack.push({ container, level });
    }

    container.items.push({ block, children: [], level });
  }

  return roots;
}

function buildListTreeContainerNode(
  container: ListTreeContainer,
  registry?: WidgetRegistry,
): RichTextNode {
  if (container.items.every(item => item.children.length === 0)) {
    return buildListRichTextNode(
      container.items.map(item => item.block),
      registry,
    );
  }

  const sourceNode = (container.sourceNode ?? {}) as RichTextNode;
  const isNumberedList = container.listType === 'number';

  return {
    ...sourceNode,
    children: container.items.map((item, index) => {
      const itemSourceNode = (item.block.data.sourceNode ?? {}) as RichTextNode;
      const innerSourceNode = item.block.data.sourceNode
        ? { ...item.block.data.sourceNode, indent: undefined }
        : undefined;
      const innerNodes = item.block.data.listHost
        ? []
        : buildTextParagraphNodes(
            {
              ...item.block,
              data: {
                ...item.block.data,
                heading: null,
                listHost: undefined,
                listLevel: undefined,
                listType: null,
                sourceNode: innerSourceNode,
                style: { ...item.block.data.style, align: 'left' },
              },
            },
            registry,
          );
      const nestedNodes = item.children.map(child =>
        buildListTreeContainerNode(child, registry),
      );
      // listHost 块只承载子 list 容器（正文由子 list 渲染）；普通 item 的嵌套
      // 子 list 以 linebreak 分隔追加在正文之后。
      let listItemChildren: RichTextNode[];
      if (item.block.data.listHost) {
        listItemChildren = nestedNodes;
      } else if (nestedNodes.length > 0) {
        listItemChildren = [
          ...innerNodes,
          { type: 'linebreak' },
          ...nestedNodes,
        ];
      } else {
        listItemChildren = innerNodes;
      }

      return {
        children: listItemChildren,
        direction: null,
        format: item.block.data.style.align ?? 'left',
        indent: item.level,
        style: '',
        textStyle: itemSourceNode.textStyle ?? '',
        type: 'extended-listitem',
        value: index + 1,
        version: 1,
      } satisfies RichTextNode;
    }),
    direction: null,
    format: '',
    indent: 0,
    listType: container.listType,
    start: 1,
    tag: isNumberedList ? 'ol' : 'ul',
    textFormat: undefined as unknown as undefined,
    textStyle: '',
    type: 'list',
    version: 1,
  };
}

export function buildListTreeRichTextNodes(
  blocks: ReadonlyArray<EditorTextBlock>,
  registry?: WidgetRegistry,
): RichTextNode[] {
  return buildListTree(blocks).map(child =>
    buildListTreeContainerNode(child, registry),
  );
}
