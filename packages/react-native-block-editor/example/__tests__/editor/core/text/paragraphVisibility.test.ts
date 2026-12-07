/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Sibling rules preserve adjacency and unresolved asynchronous content.
 */
import { createViewBlockInstances } from 'react-native-block-editor/editor/core/runtime/BlockInstance';
import type { RichTextNode } from 'react-native-block-editor/editor/types';

import {
  isBlankParagraph,
  shouldHideEmptyParagraph,
} from "@package-test/components/molecules/editor-widgets/text/paragraphVisibility";

const visible: RichTextNode = { type: 'decorator', state: true };
const empty: RichTextNode = { type: 'decorator', state: false };
const pending: RichTextNode = { type: 'decorator' };
const paragraph: RichTextNode = { type: 'paragraph', children: [] };
it.each([
  { nodes: [empty, paragraph], index: 1, hidden: true },
  { nodes: [visible, paragraph], index: 1, hidden: true },
  { nodes: [visible, paragraph, visible], index: 1, hidden: false },
  { nodes: [visible, paragraph, empty], index: 1, hidden: true },
  { nodes: [pending, paragraph], index: 1, hidden: false },
  { nodes: [visible, paragraph, pending], index: 1, hidden: false },
  { nodes: [empty, paragraph, visible], index: 1, hidden: true },
  { nodes: [paragraph, paragraph], index: 1, hidden: false },
  { nodes: [empty, paragraph, paragraph], index: 2, hidden: false },
  { nodes: [visible, paragraph, { type: 'text' }], index: 1, hidden: true },
  {
    nodes: [visible, paragraph, empty, paragraph, visible],
    index: 3,
    hidden: true,
  },
  {
    nodes: [visible, paragraph, empty, paragraph, visible],
    index: 1,
    hidden: false,
  },
])('sibling case $index hides=$hidden', ({ nodes, index, hidden }) => {
  const blocks = createViewBlockInstances(
    nodes,
    node => node.type === 'decorator',
  );
  blocks.forEach(block => {
    const hasContent = block.node.state as boolean | undefined;
    block.setIsEmpty(hasContent === undefined ? undefined : !hasContent);
  });
  expect(shouldHideEmptyParagraph(blocks[index])).toBe(hidden);
});

it.each([
  { children: [], blank: true },
  { children: [{ type: 'linebreak' }], blank: true },
  { children: [{ type: 'linebreak' }, { type: 'linebreak' }], blank: false },
  { children: [{ type: 'extended-text', text: ' ' }], blank: false },
  { children: [{ type: 'image' }], blank: false },
])('single-br contract $children', ({ children, blank }) => {
  expect(isBlankParagraph({ children })).toBe(blank);
});
