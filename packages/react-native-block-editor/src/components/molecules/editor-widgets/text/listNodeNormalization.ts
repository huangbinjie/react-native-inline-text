/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description List normalization extracted without changing rendering behavior.
 */
import { isString } from 'es-toolkit';

import type { RichTextNode } from '../../editor/view/types';

/**
 * 收集 inline 节点的可见文本（linebreak/tab 不产生可见字符）。
 * 用于识别「无文本容器 listitem」：web Lexical 在 Enter+Tab 建嵌套层级时，
 * 嵌套 list 挂在一个没有正文的空 item 的 children 上（可能带一个 linebreak）。
 * Web 渲染这类空容器项不画自身 marker，直接缩进渲染子 list ——
 * 若照常画 marker，首行会变成「• A. yyy」两个 marker 挤在一行。
 */
function getInlineVisibleText(node: RichTextNode): string {
  const type = (node.type ?? '').toLowerCase();

  if (type === 'list') {
    return '';
  }

  if (
    type === 'linebreak' ||
    type === 'break' ||
    type === 'br' ||
    type === 'tab'
  ) {
    return '';
  }

  if (isString(node.text)) {
    return node.text;
  }

  return (node.children ?? []).map(getInlineVisibleText).join('');
}

function containsListNode(node: RichTextNode): boolean {
  return (node.children ?? []).some(child => {
    const type = (child.type ?? '').toLowerCase();

    return type === 'list' || containsListNode(child);
  });
}

/**
 * Web Lexical normalizes an orphan listitem child into a nested list. Keep the
 * same visual shape for wire data that contains an empty listitem wrapper.
 */
export function flattenNestedListItemWrappers(
  children: RichTextNode[],
): RichTextNode[] {
  return children.flatMap(child => {
    const type = (child.type ?? '').toLowerCase();
    const isEmptyListItemWrapper =
      (type === 'extended-listitem' || type === 'listitem') &&
      getInlineVisibleText(child).trim() === '' &&
      containsListNode(child);

    return isEmptyListItemWrapper
      ? flattenNestedListItemWrappers(child.children ?? [])
      : [child];
  });
}

const BREAK_INLINE_TYPES = new Set(['linebreak', 'break', 'br']);
export const PRESERVE_LIST_MARKER_KEY = '__viewPreserveListMarker';

export function isLinebreakInlineNode(node: RichTextNode) {
  return BREAK_INLINE_TYPES.has((node.type ?? '').toLowerCase());
}

function isEmptyParagraphNode(node: RichTextNode) {
  const type = (node.type ?? '').toLowerCase();

  return (
    (type === 'katana-paragraph' || type === 'paragraph') &&
    !containsListNode(node) &&
    getInlineVisibleText(node).trim() === ''
  );
}

function isStructuralListItemChild(node: RichTextNode) {
  return isLinebreakInlineNode(node) || isEmptyParagraphNode(node);
}

export function isNestedListHostChildren(children: RichTextNode[]) {
  const hasListItemContent = children.some(child => {
    const type = (child.type ?? '').toLowerCase();

    return type !== 'list' && !isStructuralListItemChild(child);
  });
  const hasNestedList = children.some(
    child => (child.type ?? '').toLowerCase() === 'list',
  );

  return !hasListItemContent && hasNestedList;
}

function isEmptyListItemChildren(children: RichTextNode[]) {
  return children.every(child => getInlineVisibleText(child).trim() === '');
}

function normalizeListItemChildrenForView(children: RichTextNode[]) {
  let normalizedChildren = children.map(child => {
    const type = (child.type ?? '').toLowerCase();

    if (type !== 'katana-paragraph' && type !== 'paragraph') {
      return child;
    }

    const paragraphChildren = [...(child.children ?? [])];

    while (
      paragraphChildren.length > 0 &&
      isLinebreakInlineNode(paragraphChildren[paragraphChildren.length - 1])
    ) {
      paragraphChildren.pop();
    }

    return { ...child, children: paragraphChildren };
  });

  normalizedChildren = normalizedChildren.filter((child, index) => {
    if (!isStructuralListItemChild(child)) {
      return true;
    }

    const previousMeaningfulChild = normalizedChildren
      .slice(0, index)
      .reverse()
      .find(candidate => !isStructuralListItemChild(candidate));
    const nextMeaningfulChild = normalizedChildren
      .slice(index + 1)
      .find(candidate => !isStructuralListItemChild(candidate));

    return (
      (previousMeaningfulChild?.type ?? '').toLowerCase() !== 'list' &&
      (nextMeaningfulChild?.type ?? '').toLowerCase() !== 'list'
    );
  });

  while (normalizedChildren.length > 0) {
    const lastChild = normalizedChildren[normalizedChildren.length - 1];
    const lastType = (lastChild.type ?? '').toLowerCase();

    if (
      isLinebreakInlineNode(lastChild) ||
      ((lastType === 'katana-paragraph' || lastType === 'paragraph') &&
        getInlineVisibleText(lastChild).trim() === '')
    ) {
      normalizedChildren.pop();
      continue;
    }

    break;
  }

  return normalizedChildren;
}

export function normalizeListItemsForView(items: RichTextNode[]) {
  const normalizedItems: RichTextNode[] = [];

  for (const item of items) {
    const itemChildren = normalizeListItemChildrenForView(
      flattenNestedListItemWrappers(item.children ?? []),
    );

    const previousItem = normalizedItems[normalizedItems.length - 1];
    const previousItemHasVisibleText = previousItem
      ? getInlineVisibleText(previousItem).trim() !== ''
      : false;

    if (previousItem && isNestedListHostChildren(itemChildren)) {
      const previousChildren = normalizeListItemChildrenForView(
        flattenNestedListItemWrappers(previousItem.children ?? []),
      );

      if (
        !previousItemHasVisibleText &&
        isEmptyListItemChildren(previousChildren)
      ) {
        normalizedItems[normalizedItems.length - 1] = {
          ...previousItem,
          children: [...previousChildren, ...itemChildren],
          [PRESERVE_LIST_MARKER_KEY]: true,
        };
        continue;
      }

      if (!previousItemHasVisibleText) {
        normalizedItems.push({ ...item, children: itemChildren });
        continue;
      }

      normalizedItems[normalizedItems.length - 1] = {
        ...previousItem,
        children: [...previousChildren, ...itemChildren],
      };
      continue;
    }

    normalizedItems.push({ ...item, children: itemChildren });
  }

  return normalizedItems;
}
