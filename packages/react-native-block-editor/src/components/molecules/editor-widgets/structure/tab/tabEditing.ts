/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Web-compatible Tabs creation and paired title/panel mutations.
 */
import type { RichTextNode } from "../../../editor/types";

import { TAB_NODE } from './tabRendering';

const DEFAULT_TAB_COUNT = 2;

function element(type: string, children: RichTextNode[] = []): RichTextNode {
  return { type, children, direction: null, format: '', indent: 0, version: 1 };
}

function createTab() {
  return {
    title: element(TAB_NODE.TITLE, [
      { ...element('extended-heading'), tag: 'h2' },
    ]),
    panel: element(TAB_NODE.PANEL, [element('katana-paragraph')]),
  };
}

// Web origin/release: lexical/nodes/tabs/utils/$createDefaultTabsStructure.ts:12-30
// and nodes/tabs/constants/TabsDefaults.ts:1-2 (under apps/web-common/components-ui/).
export function createTabsNode(count = DEFAULT_TAB_COUNT): RichTextNode {
  const tabs = Array.from({ length: count }, createTab);
  return {
    ...element(TAB_NODE.CONTAINER, [
      element(
        TAB_NODE.LIST,
        tabs.map(tab => tab.title),
      ),
      element(
        TAB_NODE.CONTENT,
        tabs.map(tab => tab.panel),
      ),
    ]),
    activeTabIndex: 0,
    position: 'left',
    width: '100%',
  };
}

export function getTabParts(node: RichTextNode) {
  const list = node.children?.find(child => child.type === TAB_NODE.LIST);
  const content = node.children?.find(child => child.type === TAB_NODE.CONTENT);
  return {
    list,
    content,
    titles: list?.children ?? [],
    panels: content?.children ?? [],
  };
}

function updateParts(
  node: RichTextNode,
  titles: RichTextNode[],
  panels: RichTextNode[],
  activeTabIndex: number,
): RichTextNode {
  const { list, content } = getTabParts(node);
  return {
    ...node,
    activeTabIndex,
    children: node.children?.map(child => {
      if (child === list) return { ...child, children: titles };
      if (child === content) return { ...child, children: panels };
      return child;
    }),
  };
}

// Web: lexical/plugin/tabs/float/NewTabControl.tsx:35-60 and
// controls/InsertNewTabTo{Left,Right}MenuItem.tsx (same shared lexical directory).
export function insertTab(node: RichTextNode, index: number): RichTextNode {
  // An explicit insertion can populate a previously empty container.
  const source = node.children?.length
    ? node
    : { ...node, children: createTabsNode(0).children };
  const { list, content, titles, panels } = getTabParts(source);
  if (!list || !content || titles.length !== panels.length) return node;
  const nextTitles = [...titles];
  const nextPanels = [...panels];
  const at = Math.max(0, Math.min(index, titles.length));
  const tab = createTab();
  nextTitles.splice(at, 0, tab.title);
  nextPanels.splice(at, 0, tab.panel);
  return updateParts(source, nextTitles, nextPanels, at);
}

// Web: lexical/plugin/tabs/controls/useTabReorder.ts:9-78.
export function moveTab(
  node: RichTextNode,
  from: number,
  to: number,
  active: number,
): RichTextNode {
  const { titles, panels } = getTabParts(node);
  if (
    !titles[from] ||
    !panels[from] ||
    !titles[to] ||
    !panels[to] ||
    from === to
  )
    return node;
  const nextTitles = [...titles];
  const nextPanels = [...panels];
  nextTitles.splice(to, 0, ...nextTitles.splice(from, 1));
  nextPanels.splice(to, 0, ...nextPanels.splice(from, 1));
  let nextActive = active;
  if (active === from) nextActive = to;
  else if (from < active && to >= active) nextActive -= 1;
  else if (from > active && to <= active) nextActive += 1;
  return updateParts(node, nextTitles, nextPanels, nextActive);
}

// Web: lexical/plugin/tabs/controls/DeleteTabMenuItem.tsx:38-63.
// Removing the final title removes its entire container.
export function deleteTab(
  node: RichTextNode,
  index: number,
  active: number,
): RichTextNode | undefined {
  const { titles, panels } = getTabParts(node);
  if (!titles[index] || !panels[index]) return node;
  if (titles.length === 1) return undefined;
  const nextActive = index <= active ? Math.max(0, active - 1) : active;
  return updateParts(
    node,
    titles.filter((_, i) => i !== index),
    panels.filter((_, i) => i !== index),
    nextActive,
  );
}

export function replaceTabSection(
  node: RichTextNode,
  kind: 'title' | 'panel',
  index: number,
  children: RichTextNode[],
): RichTextNode {
  const { list, content } = getTabParts(node);
  const parent = kind === 'title' ? list : content;
  if (!parent?.children?.[index]) return node;
  return {
    ...node,
    children: node.children?.map(child =>
      child !== parent
        ? child
        : {
            ...child,
            children: child.children?.map((section, i) =>
              i === index ? { ...section, children } : section,
            ),
          },
    ),
  };
}

export function getTabText(node: RichTextNode): string {
  if (
    node.type === TAB_NODE.TITLE_PLACEHOLDER ||
    node.type === TAB_NODE.CONTENT_PLACEHOLDER
  )
    return '';
  return node.text ?? (node.children ?? []).map(getTabText).join('');
}

const INLINE_TEXT_TYPES = new Set([
  'text',
  'extended-text',
  'linebreak',
  'line-break',
  'tab',
  'link',
  'autolink',
]);
const TEXT_BLOCK_TYPES = new Set([
  'paragraph',
  'katana-paragraph',
  'heading',
  'extended-heading',
  'quote',
  'extended-quote',
]);

/** Only native-supported text enters an input; opaque descendants stay intact. */
export function isEditableTabText(node: RichTextNode): boolean {
  const inline = (child: RichTextNode): boolean =>
    INLINE_TEXT_TYPES.has(child.type ?? '') &&
    (child.children ?? []).every(inline);
  return (
    TEXT_BLOCK_TYPES.has(node.type ?? '') && (node.children ?? []).every(inline)
  );
}
