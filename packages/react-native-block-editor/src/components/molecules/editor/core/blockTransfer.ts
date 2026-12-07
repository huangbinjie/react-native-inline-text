/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description Drop geometry and document transfer for connected block lists.
 */
import { useMemoizedFn } from 'ahooks';
import { createContext, useMemo, useRef } from 'react';
import { type SharedValue, useSharedValue } from 'react-native-reanimated';

import type { EditorBlock } from '../edit/types';
import type {
  SortableItemLayout,
  SortableListLayout,
} from './sortableBlockTypes';

export const ROOT_BLOCK_LIST = 'root';
const ROOT_DROP_TOP_EDGE = 24;

export type BlockTransferRow = SortableItemLayout & {
  id: string;
  index: number;
};
export type BlockTransferLayout = Omit<SortableListLayout, 'timestamp'> & {
  ownerId?: string;
  rows: BlockTransferRow[];
  count: number;
};

export type BlockTransferDestination = {
  id: string;
  index: number;
  x: number;
  y: number;
  width: number;
};

type BlockTransferScope = {
  ownerId: string;
  getBlocks(): EditorBlock[];
  canMove(block: EditorBlock): boolean;
  replaceBlocks(blocks: EditorBlock[]): void;
  focus(id: string): void;
};

type RootScope = {
  getBlocks(): EditorBlock[];
  commit(
    updateChild: () => void,
    updateRoot: (blocks: EditorBlock[]) => EditorBlock[],
  ): boolean;
  focus(id: string): void;
};

type BlockTransfer = {
  layouts: SharedValue<Record<string, BlockTransferLayout>>;
  activeList: SharedValue<string | null>;
  destination: SharedValue<BlockTransferDestination | null | undefined>;
  register(id: string, scope: BlockTransferScope): () => void;
  move(
    source: string,
    id: string,
    destination: BlockTransferDestination,
  ): (() => void) | undefined;
};

export const BlockTransferContext = createContext<BlockTransfer | null>(null);

export function useBlockTransfer(root: RootScope) {
  const layouts = useSharedValue<Record<string, BlockTransferLayout>>({});
  const activeList = useSharedValue<string | null>(null);
  const destination = useSharedValue<
    BlockTransferDestination | null | undefined
  >(undefined);
  const scopes = useRef(new Map<string, BlockTransferScope>());
  const register = useMemoizedFn((id: string, scope: BlockTransferScope) => {
    scopes.current.set(id, scope);
    return () => {
      scopes.current.delete(id);
    };
  });
  const move = useMemoizedFn(
    (source: string, id: string, drop: BlockTransferDestination) => {
      const intoChild = source === ROOT_BLOCK_LIST;
      if (intoChild === (drop.id === ROOT_BLOCK_LIST)) return;
      const child = scopes.current.get(intoChild ? drop.id : source);
      const rootBlocks = root.getBlocks();
      if (!child || !rootBlocks.some(block => block.id === child.ownerId))
        return;
      const childBlocks = child.getBlocks();
      const from = intoChild ? rootBlocks : childBlocks;
      const to = intoChild ? childBlocks : rootBlocks;
      const block = from.find(item => item.id === id);
      if (
        !block ||
        (!intoChild && !child.canMove(block)) ||
        id === child.ownerId ||
        drop.index > to.length ||
        to.some(item => item.id === id)
      )
        return;
      const nextSource = from.filter(item => item.id !== id);
      const nextDestination = [...to];
      nextDestination.splice(drop.index, 0, block);
      const committed = root.commit(
        () => child.replaceBlocks(intoChild ? nextDestination : nextSource),
        current => {
          const next = intoChild
            ? current.filter(item => item.id !== id)
            : [...current];
          if (!intoChild) next.splice(drop.index, 0, block);
          return next;
        },
      );
      if (committed)
        return () => {
          requestAnimationFrame(() => {
            if (intoChild) scopes.current.get(drop.id)?.focus(id);
            else root.focus(id);
          });
        };
    },
  );
  return useMemo(
    () => ({ layouts, activeList, destination, register, move }),
    [layouts, activeList, destination, register, move],
  );
}

function contains(layout: BlockTransferLayout, x: number, y: number) {
  'worklet';
  return (
    x >= layout.pageX &&
    x <= layout.pageX + layout.width &&
    y >= layout.pageY &&
    y <= layout.pageY + layout.height
  );
}

function getInsertionPoint(
  id: string,
  layout: BlockTransferLayout,
  y: number,
): BlockTransferDestination {
  'worklet';
  const localY = y - layout.pageY;
  const next = layout.rows.find(row => localY < row.y + row.height / 2);
  const last = layout.rows.at(-1);
  return {
    id,
    index: next?.index ?? layout.count,
    x: layout.pageX,
    y: layout.pageY + (next?.y ?? (last ? last.y + last.height : 0)),
    width: layout.width,
  };
}

/** Undefined keeps local sorting, null cancels the drop. */
export function findBlockTransferDestination(
  layouts: Record<string, BlockTransferLayout>,
  source: string,
  itemId: string,
  x: number,
  y: number,
): BlockTransferDestination | null | undefined {
  'worklet';
  const root = layouts[ROOT_BLOCK_LIST];
  const own = layouts[source];
  if (!root || !own) return undefined;
  const panels = Object.keys(layouts).filter(id => id !== ROOT_BLOCK_LIST);
  if (source !== ROOT_BLOCK_LIST && contains(own, x, y)) return undefined;
  for (const id of panels) {
    const panel = layouts[id];
    if (!contains(panel, x, y)) continue;
    if (id === source) return undefined;
    if (source !== ROOT_BLOCK_LIST || itemId === panel.ownerId) return null;
    return getInsertionPoint(id, panel, y);
  }
  // The editor's blank space below the list is still a drop surface. The
  // caller already bounds the pointer to the visible scroll viewport.
  if (y > root.pageY + root.height) {
    if (x < root.pageX || x > root.pageX + root.width) return null;
    return source === ROOT_BLOCK_LIST
      ? undefined
      : getInsertionPoint(ROOT_BLOCK_LIST, root, y);
  }
  if (!contains(root, x, y)) {
    if (
      source === ROOT_BLOCK_LIST ||
      x < root.pageX ||
      x > root.pageX + root.width ||
      y < root.pageY - ROOT_DROP_TOP_EDGE
    )
      return null;
    return getInsertionPoint(ROOT_BLOCK_LIST, root, y);
  }
  const inPanelOwner = panels.some(id => {
    const row = root.rows.find(row => row.id === layouts[id].ownerId);
    return (
      row &&
      y > root.pageY + row.y + 8 &&
      y < root.pageY + row.y + row.height - 8
    );
  });
  if (
    inPanelOwner &&
    (source !== ROOT_BLOCK_LIST ||
      !panels.some(id => layouts[id].ownerId === itemId))
  )
    return null;
  if (source === ROOT_BLOCK_LIST) return undefined;
  return getInsertionPoint(ROOT_BLOCK_LIST, root, y);
}
