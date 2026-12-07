/**
 * Block movement commands, native selection preservation and viewport reveal.
 *
 * @author Bin Huang
 * @date 2026-10-19
 */
import { useMemoizedFn } from 'ahooks';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Keyboard, type ViewInstance } from 'react-native';

import type { EditorBlockRegistryContextValue } from '../core/context/EditorBlockRegistryContext';
import { EDITOR_TOOLBAR_VISIBLE_HEIGHT } from '../edit/constants';
import type {
  EditorBlock,
  EditorBlockLayout,
  EditorTextSelectionRange,
} from '../edit/types';
import type { ScrollablePopoverRef } from './useScrollPopoverIntoView';

interface Options {
  blocks: EditorBlock[];
  getBlocks(): EditorBlock[];
  registry: EditorBlockRegistryContextValue;
  selectedBlockId: string | null;
  nonTextBlockId: string | null;
  updateBlocks(updater: (blocks: EditorBlock[]) => EditorBlock[]): void;
  setHasChangesTrue(): void;
  blockViewRefs: React.RefObject<Map<string, ViewInstance>>;
  blockListViewRef?: React.RefObject<ViewInstance | null>;
  getBlockLayout(blockId: string): EditorBlockLayout | undefined;
  nonTextInputRef?: React.RefObject<{ focus(): void } | null>;
  scrollRef?: React.RefObject<ScrollablePopoverRef | null>;
  scrollOffsetRef?: React.RefObject<number>;
}

interface PendingMove {
  blockId: string;
  regionId: string | null;
  selection: EditorTextSelectionRange | null;
  isNonText: boolean;
  preserveViewport: boolean;
  anchor?: { blockY: number; scrollY: number };
}

type MeasuredView = { y: number; height: number };
type Measurable = {
  measureInWindow(
    callback: (x: number, y: number, width: number, height: number) => void,
  ): void;
};
const VIEWPORT_MARGIN = 8;

function measure(node: unknown): Promise<MeasuredView | null> {
  const view = node as Partial<Measurable> | null | undefined;
  if (!view?.measureInWindow) return Promise.resolve(null);
  return new Promise(resolve => {
    view.measureInWindow!((_x, y, _width, height) => resolve({ y, height }));
  });
}

export function useEditorBlockMovement({
  blocks,
  getBlocks,
  registry,
  selectedBlockId,
  nonTextBlockId,
  updateBlocks,
  setHasChangesTrue,
  blockViewRefs,
  blockListViewRef,
  getBlockLayout,
  nonTextInputRef,
  scrollRef,
  scrollOffsetRef,
}: Options) {
  const pendingMove = useRef<PendingMove | null>(null);
  const pendingKeyboardReveal = useRef<PendingMove | null>(null);
  const revealRequest = useRef(0);
  const holdingNativeFocus = useRef(false);
  // Only document blocks expose reordering. A nested input must never fall
  // back to its owner or an older selected block when publishing toolbar actions.
  const canReorderBlocks =
    registry.focusedId === null ||
    blocks.some(block => block.id === registry.focusedId);
  const targetBlockId = canReorderBlocks
    ? (nonTextBlockId ?? registry.focusedId ?? selectedBlockId)
    : null;
  const targetIndex = blocks.findIndex(block => block.id === targetBlockId);
  const stillHasFocus = useMemoizedFn((move: PendingMove) =>
    move.isNonText
      ? nonTextBlockId === move.blockId
      : registry.focusedId === move.regionId,
  );

  const revealBlock = useMemoizedFn(
    async (move: PendingMove, request: number) => {
      const scroll = scrollRef?.current;
      if (!scroll?.scrollTo || !scrollOffsetRef) return;
      const [host, block, list] = await Promise.all([
        measure(scroll),
        measure(blockViewRefs.current.get(move.blockId)),
        measure(blockListViewRef?.current),
      ]);
      if (
        !host ||
        !block ||
        revealRequest.current !== request ||
        !stillHasFocus(move)
      )
        return;

      if (move.anchor && list) {
        // Follow the layout displacement, preserving the caret's screen position
        // even inside a block taller than the viewport. No blur or HTML reset.
        // Native measurement can still reflect an in-flight layout animation.
        const layoutY = getBlockLayout(move.blockId)?.y ?? block.y - list.y;
        const y = Math.max(
          0,
          move.anchor.scrollY + layoutY - move.anchor.blockY,
        );
        if (Math.abs(y - scrollOffsetRef.current) > 1) {
          scroll.scrollTo({ y, animated: false });
        }
        return;
      }

      const top = host.y + VIEWPORT_MARGIN;
      const keyboard = Keyboard.metrics();
      const bottom =
        Math.min(
          host.y + host.height,
          keyboard
            ? keyboard.screenY - EDITOR_TOOLBAR_VISIBLE_HEIGHT
            : Number.POSITIVE_INFINITY,
        ) - VIEWPORT_MARGIN;
      if (bottom <= top) return;

      // Oversized blocks reveal their start; smaller blocks fit in the viewport.
      let delta = 0;
      if (block.height <= bottom - top && block.y + block.height > bottom) {
        delta = block.y + block.height - bottom;
      } else if (block.y < top || block.y >= bottom) {
        delta = block.y - top;
      }
      if (Math.abs(delta) > 1) {
        scroll.scrollTo({
          y: Math.max(0, scrollOffsetRef.current + delta),
          animated: false,
        });
      }
    },
  );

  const releaseNativeFocus = useMemoizedFn(() => {
    if (!holdingNativeFocus.current) return;
    holdingNativeFocus.current = false;
    registry.endNativeSync();
  });

  const cancelMove = useMemoizedFn(() => {
    pendingMove.current = null;
    pendingKeyboardReveal.current = null;
    revealRequest.current += 1;
    releaseNativeFocus();
  });

  const revealKeyboardTarget = useMemoizedFn(() => {
    const target = pendingKeyboardReveal.current;
    if (!target) return;
    pendingKeyboardReveal.current = null;
    void revealBlock(target, ++revealRequest.current);
  });

  // Measure the actual block after the keyboard has established its bounds.
  const revealAfterKeyboard = useMemoizedFn(
    (blockId: string, regionId: string | null = null) => {
      const target: PendingMove = {
        blockId,
        regionId,
        selection: null,
        isNonText: regionId === null,
        preserveViewport: false,
      };
      pendingKeyboardReveal.current = target;
      if (regionId && Keyboard.isVisible()) {
        requestAnimationFrame(() => {
          if (pendingKeyboardReveal.current === target) revealKeyboardTarget();
        });
      }
    },
  );
  useEffect(() => {
    const subscription = Keyboard.addListener(
      'keyboardDidShow',
      revealKeyboardTarget,
    );
    return () => subscription.remove();
  }, [revealKeyboardTarget]);

  useEffect(
    () => () => {
      cancelMove();
    },
    [cancelMove],
  );

  const restoreFocus = useMemoizedFn((move: PendingMove) => {
    if (pendingMove.current !== move) return false;
    if (
      !stillHasFocus(move) ||
      !getBlocks().some(block => block.id === move.blockId)
    ) {
      pendingMove.current = null;
      releaseNativeFocus();
      return false;
    }
    if (move.regionId) {
      const region = registry.getRegion(move.regionId);
      if (region?.skipNextSelectionPush)
        region.skipNextSelectionPush.current = true;
      if (region?.focus) region.focus();
      else region?.ref?.current?.focus();
    } else if (move.isNonText) {
      nonTextInputRef?.current?.focus();
    }
    return true;
  });

  const finishMove = useMemoizedFn((move: PendingMove, request: number) => {
    if (pendingMove.current !== move) return;
    pendingMove.current = null;
    if (
      move.regionId &&
      registry.focusedId === move.regionId &&
      move.selection
    ) {
      registry.getRegion(move.regionId)?.setSelection(move.selection);
      registry.pushSelection(move.regionId, move.selection);
    }
    releaseNativeFocus();
    // A new native focus wins over this operation's delayed scroll/selection.
    // Dragging already owns the viewport and must not reveal the old anchor.
    if (!stillHasFocus(move) || move.preserveViewport) return;
    void revealBlock(move, request);
  });

  useLayoutEffect(() => {
    const move = pendingMove.current;
    if (!move) return;
    const request = revealRequest.current;
    let selectionFrame: number | undefined;
    const frame = requestAnimationFrame(() => {
      if (!restoreFocus(move)) return;
      // UIKit focus can emit a collapsed selection. Restore the saved range in
      // the following frame, keeping the toolbar alive for the entire move.
      selectionFrame = requestAnimationFrame(() => finishMove(move, request));
    });
    return () => {
      cancelAnimationFrame(frame);
      if (selectionFrame !== undefined) cancelAnimationFrame(selectionFrame);
      revealRequest.current += 1;
    };
  }, [blocks, finishMove, restoreFocus]);

  const prepareMove = useMemoizedFn(
    (
      blockId: string | null = targetBlockId,
      { preserveViewport = false }: { preserveViewport?: boolean } = {},
    ) => {
      if (!blockId) return;
      const isNonText = nonTextBlockId === blockId;
      const regionId = isNonText ? null : registry.focusedId;
      const region = regionId ? registry.getRegion(regionId) : undefined;
      const oldMove = pendingMove.current;
      const layout = getBlockLayout(blockId);
      let anchor = oldMove?.blockId === blockId ? oldMove.anchor : undefined;
      if (!anchor && layout && scrollOffsetRef) {
        anchor = { blockY: layout.y, scrollY: scrollOffsetRef.current };
      }
      pendingMove.current = {
        blockId,
        regionId,
        selection: region?.getSelection() ?? null,
        isNonText,
        preserveViewport,
        anchor,
      };
      if ((regionId || isNonText) && !holdingNativeFocus.current) {
        holdingNativeFocus.current = true;
        registry.beginNativeSync();
      }
      if (regionId && Keyboard.isVisible()) {
        // Keep first responder on the stable receiver while native views reorder.
        nonTextInputRef?.current?.focus();
      }
      revealRequest.current += 1;
    },
  );

  const moveBlock = useMemoizedFn((blockId: string, delta: number) => {
    const current = getBlocks();
    const index = current.findIndex(block => block.id === blockId);
    const destination = index + delta;
    if (
      index < 0 ||
      !Number.isInteger(delta) ||
      delta === 0 ||
      destination < 0 ||
      destination >= current.length
    ) {
      return;
    }
    prepareMove(blockId);
    setHasChangesTrue();
    updateBlocks(latest => {
      const from = latest.findIndex(block => block.id === blockId);
      const next = [...latest];
      const [moved] = next.splice(from, 1);
      next.splice(from + delta, 0, moved);
      return next;
    });
  });
  const moveSelectedBlock = useMemoizedFn((delta: -1 | 1) => {
    if (targetBlockId) moveBlock(targetBlockId, delta);
  });
  const isPreservingNonTextFocus = useMemoizedFn(
    () => holdingNativeFocus.current && pendingMove.current?.isNonText === true,
  );

  return {
    canReorderBlocks,
    canMoveBlockUp: targetIndex > 0,
    canMoveBlockDown: targetIndex >= 0 && targetIndex < blocks.length - 1,
    moveBlock,
    moveSelectedBlock,
    prepareMove,
    isPreservingNonTextFocus,
    cancelMove,
    revealAfterKeyboard,
  };
}
