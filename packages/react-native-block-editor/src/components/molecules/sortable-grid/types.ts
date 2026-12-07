import type { ReactNode } from 'react';
import type React from 'react';
import type { ScrollView } from 'react-native';
import type { AnimatedRef, SharedValue } from 'react-native-reanimated';

export interface Pos {
  x: number;
  y: number;
}

export type SortableGridDragHandle = React.FC<{ children: ReactNode }>;

export interface SortableGridInjectedProps {
  index: number;
  isFirst: boolean;
  isLast: boolean;
  Handle: SortableGridDragHandle;
}

export interface SortableGridRenderComponent {
  component: React.ComponentType<any>;
  props?: Record<string, any>;
}

/**
 * 外层滚动宿主接线。
 *
 * 当 grid 自然展开在父 ScrollView 中时，拖拽触边需要驱动父级滚动，同时用父级
 * scrollY 修正拖拽元素的内容坐标。所有值都保持在 UI 线程，避免拖拽期间经过 JS。
 */
export interface SortableGridExternalScroll {
  scrollViewRef: AnimatedRef<ScrollView>;
  scrollY: SharedValue<number>;
  viewportHeight: SharedValue<number>;
  contentHeight: SharedValue<number>;
}

export interface SortableGridProps {
  count: number;
  columns?: number;
  gap?: number;
  /** 快捷方式：同时设置 itemWidth 和 itemHeight */
  itemSize?: number;
  /** 未传时 = itemSize */
  itemWidth?: number;
  /** 未传时 = itemSize */
  itemHeight?: number;
  sortableMin?: number;
  sortableMax?: number;
  disabled?: boolean;
  /** 拖拽激活态缩放倍率，1 表示不缩放；默认 1.075。 */
  dragScale?: number;
  /** 拾起态底色；默认浅灰，圆角卡片可设 transparent 避免外层矩形灰角。 */
  dragBackgroundColor?: string;
  /** 上下边缘自动滚动热区高度（pt）；默认一个 itemHeight。 */
  autoScrollThreshold?: number;
  /** 自动滚动匀速（pt/秒，须 > 0）；省略时保留原有 800ms 到边缘动画。 */
  autoScrollSpeed?: number;
  renderComponent: SortableGridRenderComponent;
  onChange?: (sortedIndices: number[]) => void;
  /** 拖拽开始时通知被拖 item 的 index（drag start） */
  onDragStart?: (index: number) => void;
  /** 拖拽结束通知（drag end，无论是否改变顺序） */
  onDragEnd?: () => void;
  /**
   * 重置信号：外部数据顺序变化（拖拽后重排 medias 等）时递增，
   * 即使 count 不变也强制 orderListSV 重置为初始顺序 [0..n-1]，
   * 让每个 SortableItem 实例回到「自己的 slot」，与重排后的渲染内容对齐，避免回弹/错位。
   */
  resetSignal?: unknown;
  /**
   * 声明本 grid 永不滚动（默认 true）：false 时内部不渲染 ScrollView、items 容器为
   * 普通 View —— 触摸路径上无 UIScrollView，行身滑动直达祖先滚动容器。
   * 用于「宿主已有滚动容器且内容恒不超高」的场景（如 Rearrange 排序屏：整个抽屉内容
   * 滚动，卡片高 = 内容高，内层滚动/自动滚动本就无效）。消费方须保证语义恒定不翻转，
   * 否则 View↔ScrollView 组件类型切换会整棵重挂载 items（拖拽态丢失）。
   */
  scrollable?: boolean;
  /**
   * `scrollable={false}` 时可接入外层 ScrollView，恢复拖拽触顶/触底自动滚动；
   * grid 仍保持自然高度，不会生成嵌套滚动容器。
   */
  externalScroll?: SortableGridExternalScroll;
}

export interface FrozenItemProps {
  dataIndex: number;
  isLast: boolean;
  positions: SharedValue<Pos[]>;
  itemWidth: number;
  itemHeight: number;
  renderComponent: SortableGridRenderComponent;
}

export interface SortableItemProps {
  id: number;
  dataIndex: number;
  isFirst: boolean;
  isLast: boolean;
  disabled?: boolean;
  dragScale: number;
  dragBackgroundColor?: string;
  autoScrollThreshold?: number;
  frozenCount: number;
  positions: SharedValue<Pos[]>;
  orderList: SharedValue<number[]>;
  columns: number;
  gap: number;
  itemWidth: number;
  itemHeight: number;
  sortableCount: number;
  containerWidth: number;
  containerHeight: number;
  activeId: SharedValue<number | null>;
  scrollY: SharedValue<number>;
  autoScrollDir: SharedValue<AutoScrollDirection>;
  viewportHeight: SharedValue<number>;
  externalScrollViewRef?: AnimatedRef<ScrollView>;
  usesExternalScroll: boolean;
  renderComponent: SortableGridRenderComponent;
}

export type AutoScrollDirection = 'up' | 'down' | 'none';
