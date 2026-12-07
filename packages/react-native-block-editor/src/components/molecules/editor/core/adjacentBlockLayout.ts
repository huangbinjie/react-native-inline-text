/**
 * @author 黄斌杰
 * @date 2026-11-16
 * @description Lay out adjacent widget frames without changing document order.
 */
import { isEqual } from 'es-toolkit';
import { useMemo, useState } from 'react';
import type { ViewStyle } from 'react-native';

import type { EditorBlock } from '../edit/types';
import type { RichTextNode } from '../types';
import type { WidgetRegistry } from './registry/WidgetRegistry';
import type { WidgetDefinition, WidgetRaw } from './registry/types';

type PairRule = {
  layout(
    first: RichTextNode,
    second: RichTextNode,
    contentWidth: number,
  ):
    | readonly [{ width: number; x: number }, { width: number; x: number }]
    | undefined;
  swap(
    first: RichTextNode,
    second: RichTextNode,
  ): readonly [RichTextNode, RichTextNode] | undefined;
};
type LayoutRule =
  | PairRule
  | { unwrap(node: RichTextNode): RichTextNode | undefined };

// Enumerable symbol metadata survives scoped definitions created with spread.
const adjacentLayoutMeta = Symbol('adjacentBlockLayout');
type AdjacentLayoutDefinition = WidgetDefinition & {
  [adjacentLayoutMeta]?: LayoutRule;
};

/** @internal Node implementations opt into the document layout projection. */
export function registerAdjacentBlockRule<TData, TRaw extends WidgetRaw>(
  definition: WidgetDefinition<TData, TRaw>,
  rule: LayoutRule,
) {
  Object.assign(definition, { [adjacentLayoutMeta]: rule });
}

export const adjacentBlockListStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
} as const satisfies ViewStyle;

function getNodeRule(node: RichTextNode, registry: WidgetRegistry) {
  const definition = registry.getByWireType(
    (node.type ?? '').toLowerCase(),
    node,
  );
  return (
    definition && (definition as AdjacentLayoutDefinition)[adjacentLayoutMeta]
  );
}

export function hasAdjacentBlockLayout(
  node: RichTextNode,
  registry: WidgetRegistry,
) {
  const rule = getNodeRule(node, registry);
  return Boolean(rule && 'layout' in rule);
}

function projectBlock(
  node: RichTextNode,
  registry: WidgetRegistry,
  rule = getNodeRule(node, registry),
): { node: RichTextNode; rule: PairRule } | undefined {
  if (!rule) return;
  if ('layout' in rule) return { node, rule };
  const child = rule.unwrap(node);
  if (child) return projectBlock(child, registry);
}

function planAdjacentBlocks(
  entries: readonly ({ node: RichTextNode; rule: PairRule } | undefined)[],
  contentWidth: number,
) {
  const styles = new Map<number, ViewStyle & { width: number; left: number }>();
  for (let index = 0; index + 1 < entries.length; index++) {
    const first = entries[index];
    const second = entries[index + 1];
    if (!first || first.rule !== second?.rule) continue;
    const pair = first.rule.layout(first.node, second.node, contentWidth);
    if (!pair) continue;
    const [firstSlot, secondSlot] = pair;
    styles.set(index, { width: firstSlot.width, left: firstSlot.x });
    styles.set(index + 1, {
      width: secondSlot.width,
      left: secondSlot.x - firstSlot.width,
      // Reserve the rest of the row without rounding the pair past Yoga's
      // available width when it adds the fractional widths and margin.
      marginRight: Math.max(
        0,
        Math.floor(contentWidth - firstSlot.width - secondSlot.width),
      ),
    });
    index++;
  }
  return styles;
}

export function getAdjacentEditorBlockStyles(
  blocks: readonly EditorBlock[],
  registry: WidgetRegistry,
  contentWidth: number,
) {
  const plan = planAdjacentBlocks(
    blocks.map(block => {
      const definition = registry.getByKey(block.widgetKey);
      if (!definition) return;
      const rule = (definition as AdjacentLayoutDefinition)[adjacentLayoutMeta];
      if (!rule) return;
      const node = definition.encode(block.data) as RichTextNode;
      return projectBlock(node, registry, rule);
    }),
    contentWidth,
  );
  return new Map(
    Array.from(plan, ([index, style]) => {
      const first = style.marginRight === undefined;
      const siblingIndex = index + (first ? 1 : -1);
      const sibling = plan.get(siblingIndex)!;
      return [
        blocks[index].id,
        {
          style,
          first,
          siblingId: blocks[siblingIndex].id,
          sibling: {
            width: sibling.width,
            offset:
              (first ? style.width : -sibling.width) +
              sibling.left -
              style.left,
          },
        },
      ] as const;
    }),
  );
}

export function useAdjacentEditorBlockStyles(
  blocks: readonly EditorBlock[],
  registry: WidgetRegistry,
  contentWidth: number,
) {
  const layout = useMemo(
    () => getAdjacentEditorBlockStyles(blocks, registry, contentWidth),
    [blocks, registry, contentWidth],
  );
  const [previous, setPrevious] = useState(layout);
  if (previous === layout) return layout;
  if (isEqual(previous, layout)) return previous;
  const next = new Map(layout);
  for (const [id, slot] of previous) {
    if (isEqual(slot, next.get(id))) next.set(id, slot);
  }
  setPrevious(next);
  return next;
}

/** A widget content write only invalidates layout when one of its pairs changes. */
export function didAdjacentLayoutChange(
  previous: EditorBlock,
  next: EditorBlock,
  blocks: EditorBlock[],
  registry: WidgetRegistry,
  contentWidth: number,
) {
  const index = blocks.indexOf(previous);
  const before = blocks[index - 1];
  const after = blocks[index + 1];
  const layout = (pair: EditorBlock[]) =>
    getAdjacentEditorBlockStyles(pair, registry, contentWidth);
  return (
    (before !== undefined &&
      !isEqual(layout([before, previous]), layout([before, next]))) ||
    (after !== undefined &&
      !isEqual(layout([previous, after]), layout([next, after])))
  );
}

export function getAdjacentViewBlockStyles(
  nodes: readonly RichTextNode[],
  registry: WidgetRegistry,
  contentWidth: number,
) {
  return planAdjacentBlocks(
    nodes.map(node => projectBlock(node, registry)),
    contentWidth,
  );
}

/** Swap visual sides together with document order for an explicitly placed pair. */
export function swapAdjacentEditorPlacements(
  first: EditorBlock,
  second: EditorBlock,
  registry: WidgetRegistry,
): [EditorBlock, EditorBlock] {
  const aDefinition = registry.getByKey(first.widgetKey)!;
  const bDefinition = registry.getByKey(second.widgetKey)!;
  const aNode = aDefinition.encode(first.data) as RichTextNode;
  const bNode = bDefinition.encode(second.data) as RichTextNode;
  const a = projectBlock(aNode, registry);
  const b = projectBlock(bNode, registry);
  if (!a || a.rule !== b?.rule) return [first, second];
  const swapped = a.rule.swap(a.node, b.node);
  if (!swapped) return [first, second];
  const replace = (
    node: RichTextNode,
    leaf: RichTextNode,
    replacement: RichTextNode,
  ): RichTextNode =>
    node === leaf
      ? replacement
      : { ...node, children: [replace(node.children![0], leaf, replacement)] };
  return [
    {
      ...first,
      data: aDefinition.decode(replace(aNode, a.node, swapped[0])),
      dirty: true,
    },
    {
      ...second,
      data: bDefinition.decode(replace(bNode, b.node, swapped[1])),
      dirty: true,
    },
  ];
}
