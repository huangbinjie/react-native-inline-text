/**
 * Sortable block document and native drag contracts.
 * @author Bin Huang
 * @date 2026-11-03
 */
import type React from 'react';
import type { ReactNode, RefObject } from 'react';
import type {
  LayoutChangeEvent,
  ScrollViewInstance,
  StyleProp,
  ViewStyle,
} from 'react-native';
import type {
  useNativeGesture,
  usePanGesture,
} from 'react-native-gesture-handler';
import type Animated from 'react-native-reanimated';
import type { AnimatedRef, SharedValue } from 'react-native-reanimated';

import type { ScrollablePopoverRef } from '../hooks/useScrollPopoverIntoView';

/** Release drag focus suppression, then focus the drop target or restore the source. */
export type FinishBlockDrag = (focusDroppedBlock?: () => void) => void;

export type BlockControlHitArea = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type BlockControlBounds = {
  ref: AnimatedRef<Animated.View>;
  areas: readonly BlockControlHitArea[];
};

export type DragHandleScope = {
  disabled: boolean;
  dragOwner: SharedValue<number | null>;
  bodyGestures: ReturnType<typeof usePanGesture>[];
  beginDrag?: () => FinishBlockDrag;
  reserveTextInput(ref: AnimatedRef<Animated.View>): () => void;
  reserveSelection(select: () => void): () => void;
  /** Raise controls above adjacent rows and exclude their hit areas from body sorting. */
  raiseControls(bounds: BlockControlBounds): () => void;
  wrapHandle(children: React.ReactElement): ReactNode;
  scrollViewRef: AnimatedRef<ScrollViewInstance>;
  scrollY: SharedValue<number>;
  prepareScroll(): void;
};

export type DragState = {
  id: string;
  index: number;
  pointerX: number;
  pointerY: number;
  startPointerX?: number;
  horizontalDirection?: -1 | 1;
  startPointerY: number;
  sourcePageY: number;
  sourceHeight: number;
  sourceCount?: number;
  startSourcePageY: number;
  width: number;
  grabOffsetX: number;
  grabOffsetY: number;
  previewScale: number;
  returning: boolean;
  destination: number;
  canceled?: boolean;
};
export type DropTarget = {
  id: string;
  index: number;
  after: boolean;
  indicatorY: number;
  swapPlacement?: boolean;
};
export type SortableDropPlacement = Pick<
  DropTarget,
  'id' | 'after' | 'swapPlacement'
>;
export type SortableItemLayout = {
  y: number;
  height: number;
  x?: number;
  width?: number;
};
export type GridDropIndicator = { x: number; y: number; height: number };
export type FlowSlot = {
  style: ViewStyle;
  first: boolean;
  siblingId: string;
  /** Sibling width and left edge relative to this item. */
  sibling?: { width: number; offset: number };
};
export type SortablePositions = {
  count: number;
  indexById: Record<string, number>;
};
export type SortableListLayout = {
  timestamp: number;
  pageX: number;
  pageY: number;
  width: number;
  height: number;
};
export type SortableHorizontalViewport = {
  ref: AnimatedRef<ScrollViewInstance>;
  offset: SharedValue<number>;
  gesture: ReturnType<typeof useNativeGesture>;
};
type SortableRowRenderer<T> =
  | {
      renderItem: (item: T, slot?: FlowSlot) => ReactNode;
      renderIndexedItem?: never;
    }
  | {
      renderItem?: never;
      renderIndexedItem: (item: T, index: number) => ReactNode;
    };

export type SortableBlockListProps<T extends { id: string }> =
  SortableRowRenderer<T> & {
    data: T[];
    disabled?: boolean;
    constrainToContainer?: boolean;
    /** Space between items, excluded from each draggable item's measured bounds. */
    gap?: number;
    style?: StyleProp<ViewStyle>;
    /** Grid items retain their natural size; hit testing uses both pointer axes. */
    layout?: 'list' | 'grid' | 'flow';
    getItemStyle?: (item: T) => StyleProp<ViewStyle>;
    getFlowSlot?: (item: T) => FlowSlot | undefined;
    handleOnly?: (item: T) => boolean;
    canDrag?: (item: T) => boolean;
    transferList?: {
      id: string;
      ownerId?: string;
      itemIds?: string[];
      active?: boolean;
    };
    canTransfer?: (item: T) => boolean;
    onItemLayout?: (id: string, event: LayoutChangeEvent) => void;
    onDrop: (id: string, delta: number, target?: SortableDropPlacement) => void;
    onDragEnd?: (id: string) => void;
    onDragStart?: () => FinishBlockDrag;
    scrollRef?: RefObject<ScrollablePopoverRef | null>;
    scrollOffsetRef?: RefObject<number>;
    /** A single-row grid in a horizontal scroller. The preview may extend past its edges. */
    horizontalViewport?: SortableHorizontalViewport;
  };

export type SortableBlockDragItemProps<T extends { id: string }> =
  SortableRowRenderer<T> & {
    drag: SharedValue<DragState | null>;
    target: SharedValue<DropTarget | null>;
    item: T;
    positions: SharedValue<SortablePositions>;
    disabled: boolean;
    handleOnly: boolean;
    grid: boolean;
    flowSlot?: FlowSlot;
    rowLayouts: SharedValue<Record<string, SortableItemLayout>>;
    gap: number;
    itemStyle?: StyleProp<ViewStyle>;
    gridIndicator: SharedValue<GridDropIndicator | null>;
    windowHeight: number;
    onDrop: (id: string, index: number, target?: SortableDropPlacement) => void;
    onDragEnd?: (id: string) => void;
    onDragStart?: () => FinishBlockDrag;
    onItemLayout?: (id: string, event: LayoutChangeEvent) => void;
    scrollViewRef: AnimatedRef<ScrollViewInstance>;
    scrollY: SharedValue<number>;
    prepareScroll: () => void;
    dragOwner: SharedValue<number | null>;
    indicatorY: SharedValue<number>;
    indicatorOpacity: SharedValue<number>;
    indicatorBoundsRef: AnimatedRef<Animated.View>;
    listLayout: SharedValue<SortableListLayout | null>;
    boundsRef?: AnimatedRef<Animated.View>;
    horizontalViewport?: SortableHorizontalViewport;
    transferListId?: string;
    canTransfer?: boolean;
  };
