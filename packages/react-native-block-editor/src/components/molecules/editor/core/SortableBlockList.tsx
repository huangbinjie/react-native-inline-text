/* eslint-disable max-lines -- Root and nested drag orchestration share one worklet boundary. */
/**
 * SortableBlockList — normal-flow blocks with a detached, read-only drag preview.
 * Inputs stay mounted; indicators and preview never participate in document layout.
 *
 * ## 文件组织
 * - sortableBlockTypes.ts: drag state, scope and list contracts.
 * - sortableBlockStyles.ts: source, preview and drop indicator styles.
 * - blockDragBounds.ts: child-list preview and pointer bounds.
 * - useBlockDragGestures.ts: native body/handle ownership and input exclusion.
 * @author Bin Huang
 * @date 2026-10-30
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  StyleSheet,
  type ViewInstance,
  findNodeHandle,
  useWindowDimensions,
} from 'react-native';
import {
  GestureDetector,
  GestureStateManager,
  type PanGestureConfig,
} from 'react-native-gesture-handler';
import Animated, {
  type AnimatedRef,
  LinearTransition,
  measure,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { getVerticalAutoScrollDirection } from '../../sortable-grid/autoScroll';
import { EDITOR_BLOCK_DRAG_OPACITY } from '../constants';
import {
  AnimatedBlockDragPreview,
  BlockDragPreviewContext,
  useBlockDragPreviewValues,
} from './BlockDragPreviewHost';
import { BlockTransferLayout } from './BlockTransferLayout';
import { SortableDropIndicator } from './SortableDropIndicator';
import {
  getBoundedBlockDragHitY,
  getBoundedBlockDragPosition,
} from './blockDragBounds';
import {
  getBlockDragHitY,
  getBlockDropTarget,
  getGridBlockDropTarget,
} from './blockDropTarget';
import {
  BlockTransferContext,
  type BlockTransferDestination,
  findBlockTransferDestination,
} from './blockTransfer';
import {
  DROP_INDICATOR_MOVE_DURATION,
  moveDropIndicator,
} from './dropIndicator';
import { sortableBlockStyles as styles } from './sortableBlockStyles';
import type {
  DragHandleScope,
  DragState,
  DropTarget,
  FinishBlockDrag,
  GridDropIndicator,
  SortableBlockDragItemProps,
  SortableBlockListProps,
  SortableItemLayout,
  SortableListLayout,
  SortablePositions,
} from './sortableBlockTypes';
import { resolveSortableLayout } from './sortableLayout';
import { useBlockDragGestures } from './useBlockDragGestures';
import { useSortableListDrop } from './useSortableListDrop';
import { useSortableListScroll } from './useSortableListScroll';
import { useSortableMeasuring } from './useSortableMeasuring';

const SortableDragContext = createContext<DragHandleScope | null>(null);
const EMPTY_INDEX: SortablePositions['indexById'] = {};
const SortableIndexContext = createContext(EMPTY_INDEX);
export const useSortableDrag = () => useContext(SortableDragContext);
/* eslint-disable react-hooks/immutability -- Reanimated worklet SharedValue writes. */
const DROP_DURATION = 350;
const BLOCK_LAYOUT_TRANSITION = LinearTransition.duration(DROP_DURATION);
const DRAG_ACTIVATION_DELAY = 400;
const PICKUP_DURATION = 180;
const PREVIEW_SHRINK_HEIGHT_RATIO = 1 / 3;

function getSortablePositions(
  data: readonly { id: string }[],
): SortablePositions {
  return {
    count: data.length,
    indexById: Object.fromEntries(data.map((item, index) => [item.id, index])),
  };
}

function SortableBlockContent<T extends { id: string }>({
  item,
  renderIndexedItem,
}: {
  item: T;
  renderIndexedItem: (item: T, index: number) => React.ReactNode;
}) {
  const index = useContext(SortableIndexContext)[item.id];
  return index === undefined ? null : renderIndexedItem(item, index);
}

function EditorBlockDragItem<T extends { id: string }>({
  drag,
  target,
  item,
  positions,
  disabled,
  handleOnly,
  grid,
  flowSlot,
  rowLayouts,
  gap,
  itemStyle,
  gridIndicator,
  windowHeight,
  onDrop,
  onDragEnd,
  onDragStart,
  onItemLayout,
  renderItem,
  renderIndexedItem,
  scrollViewRef,
  scrollY,
  prepareScroll,
  dragOwner,
  indicatorY,
  indicatorOpacity,
  indicatorBoundsRef,
  listLayout,
  boundsRef,
  horizontalViewport,
  transferListId,
  canTransfer,
}: SortableBlockDragItemProps<T>) {
  // Keep the document block instance on the JS thread.
  const itemId = item.id;
  const horizontalScrollRef = horizontalViewport?.ref;
  const horizontalScrollOffset = horizontalViewport?.offset;
  const parentDrag = useSortableDrag();
  const transfer = useContext(BlockTransferContext);
  const previewHost = useContext(BlockDragPreviewContext);
  const transferLayouts = transfer?.layouts;
  const transferActiveList = transfer?.activeList;
  const transferDestination = transfer?.destination;
  const [previewVisible, setPreviewVisible] = useState(false);
  const [raisedControls, setRaisedControls] = useState<
    Parameters<DragHandleScope['raiseControls']>[0] | null
  >(null);
  const raiseParentControls = parentDrag?.raiseControls;
  const raiseControls = useCallback<DragHandleScope['raiseControls']>(
    bounds => {
      setRaisedControls(bounds);
      const releaseParent = raiseParentControls?.(bounds);
      return () => {
        setRaisedControls(null);
        releaseParent?.();
      };
    },
    [raiseParentControls],
  );
  const [focusedInput, setFocusedInput] = useState<{
    ref: AnimatedRef<Animated.View>;
  } | null>(null);
  const reserveParentTextInput = parentDrag?.reserveTextInput;
  const reserveTextInput = useCallback(
    (ref: AnimatedRef<Animated.View>) => {
      const reservation = { ref };
      setFocusedInput(reservation);
      // An enclosing block can still own the long press while a child list
      // is handle-only or its text row has dragging disabled.
      const releaseParent = reserveParentTextInput?.(ref);
      return () => {
        setFocusedInput(current => (current === reservation ? null : current));
        releaseParent?.();
      };
    },
    [reserveParentTextInput],
  );
  const blockRef = useAnimatedRef<Animated.View>();
  const itemLayout = useSharedValue<SortableItemLayout | null>(null);
  const snapshotRef = useRef<ViewInstance>(null);
  const [snapshotTag, setSnapshotTag] = useState<number | null>(null);
  const localPreview = useBlockDragPreviewValues();
  const {
    x: previewX,
    y: previewY,
    scale: previewScale,
    size: previewSize,
    opacity: previewOpacity,
    ready: previewReady,
    progress: returnProgress,
  } = previewHost?.values ?? localPreview;
  const pickupProgress = useSharedValue(0);
  const settling = useSharedValue(false);
  const viewportBottom = useSharedValue(windowHeight);
  const finishDrag = useRef<FinishBlockDrag | undefined>(undefined);
  const dragSelection = useRef<(() => void) | undefined>(undefined);
  const reserveSelection = useCallback((select: () => void) => {
    dragSelection.current = select;
    return () => {
      dragSelection.current = undefined;
    };
  }, []);
  const preparePreview = useCallback(() => {
    finishDrag.current = onDragStart?.();
    dragSelection.current?.();
    const sourceTag = findNodeHandle(snapshotRef.current) ?? null;
    if (previewHost) previewHost.show(sourceTag);
    else setSnapshotTag(sourceTag);
    Keyboard.dismiss();
    viewportBottom.value = windowHeight;
    prepareScroll();
    setPreviewVisible(true);
  }, [
    onDragStart,
    prepareScroll,
    previewHost,
    snapshotRef,
    viewportBottom,
    windowHeight,
  ]);
  const finishPreview = useCallback(
    (completed: boolean) => {
      previewHost?.finish();
      setPreviewVisible(false);
      setSnapshotTag(null);
      const focus =
        completed && onDragEnd ? () => onDragEnd(itemId) : undefined;
      if (finishDrag.current) finishDrag.current(focus);
      else focus?.();
      finishDrag.current = undefined;
    },
    [itemId, onDragEnd, previewHost],
  );
  const commitTransfer = useCallback(
    (source: string, drop: BlockTransferDestination) => {
      const finish = finishDrag.current;
      finishDrag.current = undefined;
      const focus = transfer?.move(source, itemId, drop);
      if (!focus) setPreviewVisible(false);
      previewHost?.onLanding(() => {
        if (finish) finish(focus);
        else focus?.();
      });
    },
    [itemId, previewHost, transfer],
  );
  const finishTransfer = previewHost?.finish;
  const clearDrag = useCallback(() => {
    'worklet';
    previewOpacity.value = 0;
    previewReady.value = false;
    drag.value = null;
    dragOwner.value = null;
    if (transferActiveList?.value && transferListId) {
      transferActiveList.value = null;
      if (transferLayouts) transferLayouts.value = {};
    }
  }, [
    drag,
    dragOwner,
    previewOpacity,
    previewReady,
    transferActiveList,
    transferLayouts,
    transferListId,
  ]);
  const resolveTransfer = useCallback(
    (current: DragState) => {
      'worklet';
      if (
        !transferListId ||
        !transferLayouts ||
        transferActiveList?.value !== transferListId
      )
        return undefined;
      if (Object.keys(transferLayouts.value).length <= 1) return undefined;
      const viewport = measure(scrollViewRef);
      if (
        viewport &&
        (current.pointerY < viewport.pageY ||
          current.pointerY >=
            Math.min(viewport.pageY + viewport.height, windowHeight))
      )
        return null;
      return findBlockTransferDestination(
        transferLayouts.value,
        transferListId,
        current.id,
        current.pointerX,
        current.pointerY,
      );
    },
    [
      transferListId,
      transferLayouts,
      transferActiveList,
      scrollViewRef,
      windowHeight,
    ],
  );
  useAnimatedReaction(
    () => previewReady.value,
    ready => {
      const current = drag.value;
      if (!ready || current?.id !== itemId || current.returning) return;
      const viewport = measure(scrollViewRef);
      const visibleHeight = viewport
        ? Math.min(viewport.height, viewportBottom.value - viewport.pageY)
        : viewportBottom.value;
      // Crop very tall blocks instead of shrinking the entire list to a sliver.
      const maxHeight = visibleHeight * PREVIEW_SHRINK_HEIGHT_RATIO;
      const scale = current.sourceHeight > maxHeight ? 0.6 : 1;
      previewSize.value = {
        width: current.width,
        height: Math.min(current.sourceHeight, maxHeight / scale),
      };
      drag.value = { ...current, previewScale: scale };
      // Native layout can precede painting. Fade in to avoid a white flash.
      previewOpacity.value = withTiming(EDITOR_BLOCK_DRAG_OPACITY, {
        duration: PICKUP_DURATION,
      });
      pickupProgress.value = withTiming(1, { duration: PICKUP_DURATION });
      previewScale.value = withTiming(scale, { duration: PICKUP_DURATION });
    },
  );
  // Register a row's UI frame worklet once per drag scope, not on each edit.
  const measureDragFrame = useCallback<Parameters<typeof useFrameCallback>[0]>(
    ({ timeSincePreviousFrame, timestamp }) => {
      'worklet';
      const current = drag.value;
      if (!current) return;
      const { indexById, count } = positions.value;
      const index = indexById[itemId];
      if (index === undefined) return;
      const resolved = resolveSortableLayout({
        itemId,
        sourceId: current.id,
        itemLayout: itemLayout.value,
        listLayout: listLayout.value,
        itemRef: blockRef,
        listRef: indicatorBoundsRef,
        timestamp: timestamp ?? 0,
        measureLayout: measure,
      });
      const measuredList = resolved.listLayout;
      const layout = resolved.layout;
      listLayout.value = resolved.listLayout;
      if (!layout) return;
      const horizontalBounds = horizontalScrollRef
        ? measure(horizontalScrollRef)
        : null;
      const bounds =
        boundsRef && !horizontalScrollRef
          ? (measuredList ?? measure(boundsRef))
          : null;
      const hitBounds = horizontalBounds ?? measuredList;
      const gridHitY = horizontalScrollRef
        ? layout.pageY + layout.height / 2
        : current.pointerY;
      // Use the card center for column hit testing regardless of handle position.
      // Only the hit is clamped; the preview can follow the finger outside.
      const gridHitX =
        grid && hitBounds
          ? Math.min(
              hitBounds.pageX + hitBounds.width - 0.5,
              Math.max(
                hitBounds.pageX,
                current.pointerX +
                  (current.previewScale === 1
                    ? current.width / 2 - current.grabOffsetX
                    : 0),
              ),
            )
          : current.pointerX;
      const pointerY = getBlockDragHitY(
        current.pointerY,
        current.startPointerY,
        current.id === itemId ? layout.pageY : current.sourcePageY,
        current.sourceHeight,
        current.startSourcePageY,
        bounds
          ? getBoundedBlockDragHitY(
              current.pointerY,
              current.grabOffsetY,
              current.sourceHeight,
              current.previewScale,
              bounds,
            )
          : undefined,
      );
      const alongColumn =
        grid &&
        (!flowSlot ||
          Math.abs(
            current.pointerX - (current.startPointerX ?? current.pointerX),
          ) >
            Math.abs(
              current.pointerY -
                current.startPointerY +
                current.startSourcePageY -
                current.sourcePageY,
            ));
      if (current.id === itemId) {
        if (current.returning) {
          if (
            (index === current.destination ||
              (grid &&
                (index !== current.index || count !== current.sourceCount))) &&
            !settling.value
          ) {
            settling.value = true;
            previewX.value = withTiming(layout.pageX, {
              duration: DROP_DURATION,
            });
            previewY.value = withTiming(layout.pageY, {
              duration: DROP_DURATION,
            });
            previewScale.value = withTiming(1, { duration: DROP_DURATION });
            // An unchanged scale completes immediately; progress owns the return.
            returnProgress.value = withTiming(
              1,
              { duration: DROP_DURATION },
              finished => {
                if (finished) {
                  clearDrag();
                  scheduleOnRN(finishPreview, !current.canceled);
                }
              },
            );
          }
          return;
        }
        const offsetX =
          current.previewScale === 1 ? current.grabOffsetX : current.width / 2;
        const offsetY =
          current.previewScale === 1
            ? current.grabOffsetY
            : previewSize.value.height / 2;
        previewX.value =
          layout.pageX +
          (current.pointerX - offsetX - layout.pageX) * pickupProgress.value;
        previewY.value =
          layout.pageY +
          (horizontalScrollRef
            ? 0
            : current.pointerY - offsetY - layout.pageY) *
            pickupProgress.value;
        if (bounds) {
          const position = getBoundedBlockDragPosition({
            x: previewX.value,
            y: previewY.value,
            width: current.width,
            height: previewSize.value.height,
            scale: previewScale.value,
            bounds,
          });
          previewX.value = position.x;
          previewY.value = position.y;
        }
        if (current.sourcePageY !== layout.pageY) {
          drag.value = { ...current, sourcePageY: layout.pageY };
        }
        if (
          alongColumn &&
          getGridBlockDropTarget(
            gridHitX,
            gridHitY,
            layout,
            index,
            current.index,
          )
        ) {
          target.value = { id: itemId, index, after: false, indicatorY: 0 };
          indicatorOpacity.value = 0;
        }
        const drop = resolveTransfer(current);
        if (transferDestination && transferListId)
          transferDestination.value = drop;
        if (drop !== undefined) {
          target.value = null;
          indicatorOpacity.value = 0;
        } else if (
          !grid &&
          (pointerY === null ||
            (pointerY >= layout.pageY &&
              pointerY < layout.pageY + layout.height))
        ) {
          const currentTarget = target.value;
          if (currentTarget?.id !== itemId || currentTarget.after) {
            gridIndicator.value = null;
            moveDropIndicator(
              target,
              indicatorY,
              indicatorOpacity,
              { id: itemId, index, after: false },
              layout,
              measuredList,
            );
          }
        }
        if (horizontalScrollRef && horizontalScrollOffset) {
          if (horizontalBounds && measuredList) {
            const { pageX, width } = horizontalBounds;
            const threshold = Math.min(48, width / 4);
            // The handle sits at the left of the image. Its far edge can reach
            // the viewport boundary while the pointer is still near the left.
            const cardWidth = current.width * current.previewScale;
            const cardStart =
              current.pointerX - offsetX + (current.width - cardWidth) / 2;
            const direction = current.horizontalDirection;
            const towardEdge =
              direction === 1
                ? cardStart + cardWidth >= pageX + width ||
                  current.pointerX >= pageX + width - threshold
                : cardStart <= pageX || current.pointerX <= pageX + threshold;
            if (direction && towardEdge) {
              const offset = horizontalScrollOffset.value;
              const max = Math.max(0, measuredList.width - width);
              const next = Math.max(
                0,
                Math.min(
                  max,
                  offset + direction * (timeSincePreviousFrame ?? 16) * 0.55,
                ),
              );
              if (next !== offset) {
                horizontalScrollOffset.value = next;
                scrollTo(horizontalScrollRef, next, 0, false);
              }
            }
          }
          return;
        }
        const viewport = measure(scrollViewRef);
        if (viewport) {
          const visibleHeight = Math.min(
            viewport.height,
            viewportBottom.value - viewport.pageY,
          );
          const direction = getVerticalAutoScrollDirection(
            current.pointerY,
            viewport.pageY,
            visibleHeight,
            Math.min(96, visibleHeight / 2),
          );
          if (direction !== 'none' && pointerY !== null) {
            let delta =
              (timeSincePreviousFrame ?? 16) *
              0.55 *
              (direction === 'up' ? -1 : 1);
            if (bounds) {
              delta = Math.min(
                Math.max(delta, Math.min(0, bounds.pageY - viewport.pageY)),
                Math.max(
                  0,
                  bounds.pageY + bounds.height - viewport.pageY - visibleHeight,
                ),
              );
            }
            const nextScrollY = Math.max(0, scrollY.value + delta);
            scrollY.value = nextScrollY;
            scrollTo(scrollViewRef, 0, nextScrollY, false);
          }
        }
        return;
      }
      if (current.returning) return;
      if (
        transferActiveList?.value === transferListId &&
        transferDestination?.value !== undefined
      )
        return;
      if (alongColumn) {
        const next = getGridBlockDropTarget(
          gridHitX,
          gridHitY,
          layout,
          index,
          current.index,
        );
        const previous = target.value;
        if (
          next &&
          measuredList &&
          (gridIndicator.value === null ||
            previous?.id !== itemId ||
            previous.after !== next.after)
        ) {
          const sameRow = flowSlot?.siblingId === current.id;
          const sourceX =
            (current.startPointerX ?? current.pointerX) - current.grabOffsetX;
          const swapPlacement =
            sameRow && next.after === layout.pageX > sourceX;
          target.value = {
            id: itemId,
            ...next,
            index: sameRow
              ? swapPlacement
                ? index
                : current.index
              : next.index,
            ...(swapPlacement ? { swapPlacement: true } : null),
            indicatorY: 0,
          };
          const edgeX = layout.pageX - measuredList.pageX;
          const rect = {
            x: Math.min(
              measuredList.width - 1,
              Math.max(
                1,
                edgeX + (next.after ? layout.width + gap / 2 : -gap / 2),
              ),
            ),
            y: layout.pageY - measuredList.pageY,
            height: layout.height,
          };
          gridIndicator.value =
            !gridIndicator.value || !previous || previous.id === current.id
              ? rect
              : withTiming(rect, { duration: DROP_INDICATOR_MOVE_DURATION });
          indicatorOpacity.value = withTiming(1, { duration: 80 });
        }
        return;
      }
      if (pointerY === null) return;
      const firstTarget = current.index === 0 ? 1 : 0;
      const lastIndex = count - 1;
      const lastTarget =
        current.index === lastIndex ? lastIndex - 1 : lastIndex;
      const firstInRow = flowSlot && !flowSlot.first ? index - 1 : index;
      const lastInRow = flowSlot?.first ? index + 1 : index;
      const height = flowSlot
        ? Math.max(
            layout.height,
            rowLayouts.value[flowSlot.siblingId]?.height ?? 0,
          )
        : layout.height;
      if (
        (pointerY < layout.pageY && firstInRow > firstTarget) ||
        (pointerY >= layout.pageY + height && lastInRow < lastTarget)
      )
        return;
      const after = pointerY >= layout.pageY + height / 2;
      const boundaryIndex = after ? lastInRow : firstInRow;
      const boundaryId =
        flowSlot && boundaryIndex !== index ? flowSlot.siblingId : itemId;
      const next = getBlockDropTarget(
        pointerY,
        layout.pageY,
        height,
        boundaryIndex,
        current.index,
      );
      if (
        gridIndicator.value !== null ||
        target.value?.id !== boundaryId ||
        target.value.after !== next.after ||
        target.value.index !== next.index
      ) {
        if (gridIndicator.value !== null) target.value = null;
        gridIndicator.value = null;
        moveDropIndicator(
          target,
          indicatorY,
          indicatorOpacity,
          { id: boundaryId, ...next },
          { pageY: layout.pageY, height },
          measuredList,
        );
      }
    },
    [
      blockRef,
      boundsRef,
      horizontalScrollRef,
      horizontalScrollOffset,
      gap,
      grid,
      flowSlot,
      rowLayouts,
      gridIndicator,
      positions,
      drag,
      finishPreview,
      clearDrag,
      indicatorBoundsRef,
      indicatorOpacity,
      indicatorY,
      itemId,
      itemLayout,
      listLayout,
      pickupProgress,
      previewScale,
      previewSize,
      previewX,
      previewY,
      returnProgress,
      scrollViewRef,
      scrollY,
      settling,
      target,
      resolveTransfer,
      transferActiveList,
      transferDestination,
      transferListId,
      viewportBottom,
    ],
  );
  const frame = useFrameCallback(measureDragFrame, false);
  useSortableMeasuring(drag, frame);
  const finishGesture = useCallback(
    (event: {
      absoluteX?: number;
      absoluteY?: number;
      canceled?: boolean;
      handlerTag: number;
    }) => {
      'worklet';
      // Reordering can detach the old native gesture and emit a late cancel.
      // The first release already owns the drop and focus restoration.
      if (
        dragOwner.value !== event.handlerTag ||
        drag.value?.id !== itemId ||
        drag.value.returning
      )
        return;
      const index = positions.value.indexById[itemId] ?? drag.value.index;
      const drop = event.canceled
        ? null
        : resolveTransfer({
            ...drag.value,
            pointerX: event.absoluteX ?? drag.value.pointerX,
            pointerY: event.absoluteY ?? drag.value.pointerY,
          });
      const canceled = event.canceled === true || drop === null;
      const destination =
        !canceled && !drop && target.value ? target.value.index : index;
      if (
        grid &&
        !canceled &&
        !drop &&
        target.value &&
        target.value.id !== itemId
      ) {
        scheduleOnRN(onDrop, itemId, destination, {
          id: target.value.id,
          after: target.value.after,
          ...(target.value.swapPlacement ? { swapPlacement: true } : null),
        });
      } else if (destination !== index)
        scheduleOnRN(onDrop, itemId, destination);
      target.value = null;
      if (transferDestination && transferListId)
        transferDestination.value = undefined;
      indicatorOpacity.value = withTiming(0, { duration: 80 });
      drag.value = {
        ...drag.value,
        returning: true,
        destination,
        canceled,
      };
      if (drop && transferListId && finishTransfer) {
        // Keep the source frame from running local settling while the editor
        // preview finishes the transfer after the source row has unmounted.
        settling.value = true;
        const { width, height } = previewSize.value;
        const scale = Math.min(1, drop.width / width);
        scheduleOnRN(commitTransfer, transferListId, drop);
        previewX.value = withTiming(drop.x - (width * (1 - scale)) / 2, {
          duration: DROP_DURATION,
        });
        previewY.value = withTiming(drop.y - (height * (1 - scale)) / 2, {
          duration: DROP_DURATION,
        });
        previewScale.value = withTiming(scale, { duration: DROP_DURATION });
        returnProgress.value = withTiming(
          1,
          { duration: DROP_DURATION },
          finished => {
            if (finished) {
              clearDrag();
              scheduleOnRN(finishTransfer);
            }
          },
        );
      }
    },
    [
      grid,
      dragOwner,
      drag,
      itemId,
      target,
      positions,
      onDrop,
      indicatorOpacity,
      resolveTransfer,
      transferDestination,
      transferListId,
      finishTransfer,
      settling,
      commitTransfer,
      previewX,
      previewY,
      previewScale,
      previewSize,
      returnProgress,
      clearDrag,
    ],
  );
  const gestureConfig = useMemo<PanGestureConfig>(
    () => ({
      enabled: !disabled,
      block: parentDrag?.bodyGestures,
      activateAfterLongPress: DRAG_ACTIVATION_DELAY,
      shouldCancelWhenOutside: false,
      onActivate: event => {
        'worklet';
        // iOS long-press timers can emit ACTIVE after a child claimed the touch.
        if (dragOwner.value !== null && dragOwner.value !== event.handlerTag) {
          GestureStateManager.fail(event.handlerTag);
          return;
        }
        const layout = measure(blockRef);
        if (!layout || drag.value) return;
        const index = positions.value.indexById[itemId];
        if (index === undefined) return;
        dragOwner.value = event.handlerTag;
        if (
          canTransfer &&
          transferListId &&
          transferActiveList &&
          finishTransfer
        )
          transferActiveList.value = transferListId;
        previewX.value = layout.pageX;
        previewY.value = layout.pageY;
        previewScale.value = 1;
        previewSize.value = { width: layout.width, height: layout.height };
        previewOpacity.value = 0;
        previewReady.value = false;
        pickupProgress.value = 0;
        returnProgress.value = 0;
        settling.value = false;
        drag.value = {
          id: itemId,
          index,
          pointerX: event.absoluteX,
          pointerY: event.absoluteY,
          startPointerX: event.absoluteX,
          startPointerY: event.absoluteY,
          sourcePageY: layout.pageY,
          startSourcePageY: layout.pageY,
          sourceHeight: layout.height,
          sourceCount: positions.value.count,
          width: layout.width,
          grabOffsetX: event.absoluteX - layout.pageX,
          grabOffsetY: event.absoluteY - layout.pageY,
          previewScale: 1,
          returning: false,
          destination: index,
        };
        target.value = { id: itemId, index, after: false, indicatorY: 0 };
        scheduleOnRN(preparePreview);
      },
      onUpdate: event => {
        'worklet';
        if (
          dragOwner.value !== event.handlerTag ||
          drag.value?.id !== itemId ||
          drag.value.returning
        )
          return;
        drag.value = {
          ...drag.value,
          pointerX: event.absoluteX,
          pointerY: event.absoluteY,
          ...(horizontalScrollRef && event.absoluteX !== drag.value.pointerX
            ? {
                horizontalDirection:
                  event.absoluteX > drag.value.pointerX ? 1 : -1,
              }
            : {}),
        };
      },
      onDeactivate: finishGesture,
      // Some pointer paths finalize without dispatching onDeactivate. Keep
      // the detached preview from outliving the native gesture in that case.
      onFinalize: finishGesture,
    }),
    [
      disabled,
      dragOwner,
      parentDrag?.bodyGestures,
      blockRef,
      drag,
      horizontalScrollRef,
      itemId,
      positions,
      target,
      previewX,
      previewY,
      previewScale,
      previewSize,
      previewOpacity,
      previewReady,
      pickupProgress,
      returnProgress,
      settling,
      preparePreview,
      finishGesture,
      transferActiveList,
      transferListId,
      canTransfer,
      finishTransfer,
    ],
  );
  const { gesture, handleGesture } = useBlockDragGestures({
    config: gestureConfig,
    handleOnly,
    drag,
    dragOwner,
    parentBodies: parentDrag?.bodyGestures,
    viewportGesture: horizontalViewport?.gesture,
    focusedInput,
    raisedControls,
    nested: parentDrag !== null,
  });
  const dragScope = useMemo<DragHandleScope>(
    () => ({
      disabled,
      bodyGestures: [gesture, ...(parentDrag?.bodyGestures ?? [])],
      dragOwner,
      beginDrag: onDragStart,
      reserveTextInput,
      reserveSelection,
      raiseControls,
      wrapHandle: children => (
        <GestureDetector gesture={handleGesture}>{children}</GestureDetector>
      ),
      scrollViewRef,
      scrollY,
      prepareScroll,
    }),
    [
      disabled,
      dragOwner,
      gesture,
      onDragStart,
      parentDrag?.bodyGestures,
      reserveTextInput,
      reserveSelection,
      raiseControls,
      handleGesture,
      scrollViewRef,
      scrollY,
      prepareScroll,
    ],
  );
  const sourceStyle = useAnimatedStyle(() => ({
    opacity: drag.value?.id === itemId ? 1 - 0.35 * pickupProgress.value : 1,
  }));
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { x, y, width, height } = event.nativeEvent.layout;
      itemLayout.value = { x, y, width, height };
      onItemLayout?.(itemId, event);
    },
    [itemId, itemLayout, onItemLayout],
  );
  return (
    <Animated.View
      ref={blockRef}
      collapsable={false}
      style={[styles.item, itemStyle, raisedControls && styles.raisedControls]}
      layout={previewVisible ? undefined : BLOCK_LAYOUT_TRANSITION}
      onLayout={handleLayout}
    >
      <SortableDragContext.Provider value={dragScope}>
        <GestureDetector gesture={gesture}>
          <Animated.View
            ref={snapshotRef}
            collapsable={false}
            style={[
              styles.item,
              { flexGrow: StyleSheet.flatten(itemStyle)?.flexGrow },
              sourceStyle,
            ]}
          >
            {renderIndexedItem ? (
              <SortableBlockContent
                item={item}
                renderIndexedItem={renderIndexedItem}
              />
            ) : (
              renderItem(item, flowSlot)
            )}
          </Animated.View>
        </GestureDetector>
      </SortableDragContext.Provider>
      {!previewHost && previewVisible ? (
        <AnimatedBlockDragPreview
          sourceTag={snapshotTag}
          values={localPreview}
        />
      ) : null}
    </Animated.View>
  );
}

const MemoizedEditorBlockDragItem = React.memo(
  EditorBlockDragItem,
) as typeof EditorBlockDragItem;

export function SortableBlockList<T extends { id: string }>({
  data,
  disabled = false,
  constrainToContainer = false,
  gap,
  style,
  layout = 'list',
  getItemStyle,
  getFlowSlot,
  handleOnly,
  canDrag,
  transferList,
  canTransfer,
  renderItem,
  renderIndexedItem,
  onDrop,
  onDragEnd,
  onDragStart,
  onItemLayout,
  scrollRef,
  scrollOffsetRef,
  horizontalViewport,
}: SortableBlockListProps<T>) {
  const parentDrag = useSortableDrag();
  const beginDrag = onDragStart ?? parentDrag?.beginDrag;
  const ownDragOwner = useSharedValue<number | null>(null);
  const dragOwner = parentDrag?.dragOwner ?? ownDragOwner;
  const { height: windowHeight } = useWindowDimensions();
  const drag = useSharedValue<DragState | null>(null);
  const target = useSharedValue<DropTarget | null>(null);
  const gridIndicator = useSharedValue<GridDropIndicator | null>(null);
  const indicatorY = useSharedValue(0),
    indicatorOpacity = useSharedValue(0);
  const { scrollViewRef, scrollY, prepareScroll } = useSortableListScroll(
    scrollRef,
    scrollOffsetRef,
  );
  const boundsRef = useAnimatedRef<Animated.View>();
  const listLayout = useSharedValue<SortableListLayout | null>(null);
  // Keep the index context stable when an edit changes only row content.
  const [order, setOrder] = useState(() => getSortablePositions(data));
  if (
    order.count !== data.length ||
    data.some((item, index) => order.indexById[item.id] !== index)
  ) {
    setOrder(getSortablePositions(data));
  }
  const positions = useSharedValue(order);
  useLayoutEffect(() => {
    positions.value = order;
  }, [order, positions]);
  const handleDrop = useSortableListDrop(data, onDrop);
  const transferListId = transferList?.id;
  const measuredRows = useRef<Record<string, SortableItemLayout>>({});
  const rowLayouts = useSharedValue<Record<string, SortableItemLayout>>({});
  const handleLayout = useCallback(
    (id: string, event: LayoutChangeEvent) => {
      if (transferListId || layout === 'flow') {
        const { y, height } = event.nativeEvent.layout;
        measuredRows.current[id] = { y, height };
        rowLayouts.value = { ...measuredRows.current };
      }
      onItemLayout?.(id, event);
    },
    [layout, onItemLayout, rowLayouts, transferListId],
  );
  return (
    <SortableIndexContext.Provider
      value={renderIndexedItem ? order.indexById : EMPTY_INDEX}
    >
      <Animated.View
        ref={boundsRef}
        collapsable={false}
        style={[
          styles.item,
          { rowGap: gap },
          layout !== 'list'
            ? {
                flexDirection: 'row',
                flexWrap: 'wrap',
                // Measure the card itself for the snapshot, including in mixed-height rows.
                alignItems: 'flex-start',
                columnGap: gap,
              }
            : undefined,
          style,
        ]}
      >
        {data.map(item => {
          const flowSlot = getFlowSlot?.(item);
          const itemStyle = flowSlot?.style ?? getItemStyle?.(item);
          return (
            <MemoizedEditorBlockDragItem
              key={item.id}
              item={item}
              positions={positions}
              disabled={
                disabled ||
                parentDrag?.disabled === true ||
                canDrag?.(item) === false
              }
              grid={layout === 'grid' || Boolean(flowSlot)}
              flowSlot={flowSlot}
              rowLayouts={rowLayouts}
              gap={gap ?? 0}
              itemStyle={itemStyle}
              gridIndicator={gridIndicator}
              handleOnly={handleOnly?.(item) ?? false}
              windowHeight={windowHeight}
              drag={drag}
              dragOwner={dragOwner}
              indicatorY={indicatorY}
              indicatorOpacity={indicatorOpacity}
              indicatorBoundsRef={boundsRef}
              listLayout={listLayout}
              boundsRef={constrainToContainer ? boundsRef : undefined}
              horizontalViewport={horizontalViewport}
              target={target}
              onDrop={handleDrop}
              onDragEnd={onDragEnd}
              onDragStart={beginDrag}
              onItemLayout={handleLayout}
              {...(renderIndexedItem ? { renderIndexedItem } : { renderItem })}
              scrollViewRef={parentDrag?.scrollViewRef ?? scrollViewRef}
              scrollY={parentDrag?.scrollY ?? scrollY}
              prepareScroll={parentDrag?.prepareScroll ?? prepareScroll}
              transferListId={transferListId}
              canTransfer={canTransfer?.(item)}
            />
          );
        })}
        <SortableDropIndicator
          indicatorY={indicatorY}
          indicatorOpacity={indicatorOpacity}
          gridIndicator={layout !== 'list' ? gridIndicator : undefined}
        />
        {transferList && transferList.active !== false ? (
          <BlockTransferLayout
            transferList={transferList}
            boundsRef={boundsRef}
            indexById={order.indexById}
            rowLayouts={rowLayouts}
          />
        ) : null}
      </Animated.View>
    </SortableIndexContext.Provider>
  );
}
