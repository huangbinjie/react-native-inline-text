/**
 * useScrollPopoverIntoView — 选中媒体块后，把 popover 菜单自动滚入可见区域。
 *
 * ## 背景
 * `RichTextEditor` 的 selected block popover 是 `position: 'absolute'`，
 * 坐标基于内部 blockList 容器。外层是 `KeyboardAwareScrollView`，当图片很高
 * （用户长按图片中/下部）时，popover 计算出的合法 top 可能落在用户当前视口
 * 之外，导致菜单看不到。
 *
 * ## 策略
 * 在 popover 的 absolute wrap 容器上挂 ref，当 popover 的 top 变化时
 * （即选中块或 popover 位置变化），用 `measureInWindow` 拿到它在屏幕坐标系
 * 下的真实位置，与 ScrollView 当前可见视口比较：
 *   - 若 popover 顶部在视口上方（被遮挡 / 不可见）→ 向上滚动露出顶部
 *   - 若 popover 底部在视口下方 → 向下滚动露出底部
 * 一切使用屏幕绝对坐标，不依赖 blockList → ScrollView content 坐标系换算，
 * 对任何外层 padding/nesting 都正确。
 *
 * ## scrollOffset 同步
 * RN ScrollView 没有同步读取 contentOffset 的 API，所以本 hook 通过外部
 * 传入的 `scrollOffsetRef`（由 Screen 层 onScroll 维护）拿当前 offset。
 * `scrollTo` 用 "当前 offset + 屏幕测量出的 delta" 作为目标 y。
 *
 * ## 注意
 * 此 hook 仅在 popover 真的不在视口内时才滚动，否则不触发 scrollTo，避免抢
 * 用户主动滚动操作。
 */
import { isFunction, isNumber } from 'es-toolkit';
import { useEffect } from 'react';
import type { View as RNView } from 'react-native';

// popover 上/下方与视口边界的最小留白
const POPOVER_VIEWPORT_MARGIN = 16;

/**
 * 只需要 scrollTo 能力的可滚动节点接口。
 * KeyboardAwareScrollView、ScrollView、FlatList 都满足。
 */
export type ScrollablePopoverRef = {
  scrollTo?: (options?: { animated?: boolean; x?: number; y?: number }) => void;
};

type ScreenMeasure = {
  height: number;
  pageY: number;
};

/**
 * 测量节点在屏幕坐标系下的位置。RN View.measureInWindow 签名为
 * `(x, y, width, height) => void`。我们只需要 y (pageY) 和 height。
 *
 * 重要：必须用 dot-call 形式（`node.measureInWindow(cb)`）保留 `this` 绑定。
 * `const fn = node.measureInWindow; fn(cb)` 会让 native host method 丢失
 * this 上下文，导致 measureInWindow 静默不回调。
 */
type NodeWithMeasure = { measureInWindow: (cb: MeasureCallback) => void };
type MeasureCallback = (
  x: number,
  y: number,
  width: number,
  height: number,
) => void;

function measureNode(node: unknown): Promise<ScreenMeasure | null> {
  const nodeWithMeasure = node as NodeWithMeasure | null;

  if (!nodeWithMeasure || !isFunction(nodeWithMeasure.measureInWindow)) {
    return Promise.resolve(null);
  }

  return new Promise(resolve => {
    try {
      nodeWithMeasure.measureInWindow(
        (x: number, y: number, width: number, height: number) => {
          if (!isNumber(y) || !isNumber(height)) {
            resolve(null);
            return;
          }

          resolve({ height, pageY: y });
        },
      );
    } catch {
      resolve(null);
    }
  });
}

export interface UseScrollPopoverIntoViewOptions {
  /**
   * 外层 ScrollView 的 ref。由 Screen 层创建后透传("popoverScrollRef")。
   * 接受任何带 scrollTo 能力的节点（KeyboardAwareScrollView / ScrollView）。
   */
  scrollViewRef: React.RefObject<ScrollablePopoverRef | null>;
  /**
   * 由 Screen 层 onScroll 维护的 offset ref（同样透传）。scrollTo 需要据此
   * 把增量 delta 换算成绝对目标 y。
   */
  scrollOffsetRef: React.RefObject<number>;
  /**
   * popover wrap view 的 ref。必须挂到 popover 的 absolute 定位容器。
   */
  popoverRef: React.RefObject<RNView | null>;
  /**
   * popover 当前在 blockList 内的 top（pixel）。变化时触发重新测量。
   * 传 null / undefined 表示 popover 未显示，不执行任何动作。
   */
  popoverTop: number | null | undefined;
  /**
   * 估算的 popover 高度，用于判断底部是否在视口外。默认 44。
   */
  popoverEstimatedHeight?: number;
}

/**
 * 选中的媒体块 popover 不在视口内时，自动 scroll 使其可见。
 *
 * 调用方（RichTextEditor）拥有 popoverRef / popoverTop；Screen 层拥有
 * scrollViewRef 和 offsetRef。两者通过 props 交付到 hook。
 */
export function useScrollPopoverIntoView({
  scrollViewRef,
  scrollOffsetRef,
  popoverRef,
  popoverTop,
  popoverEstimatedHeight = 44,
}: UseScrollPopoverIntoViewOptions) {
  useEffect(() => {
    if (popoverTop == null) {
      return;
    }

    const popoverNode = popoverRef.current;
    const scrollView = scrollViewRef.current;

    if (!popoverNode || !scrollView) {
      return;
    }

    // 用 raf 等一帧让 popover 的 absolute 定位布局生效后再测量。
    const rafId = requestAnimationFrame(() => {
      void Promise.all([
        measureNode(popoverNode),
        measureNode(scrollView),
      ]).then(([popoverMeasure, scrollMeasure]) => {
        if (!popoverMeasure || !scrollMeasure) {
          return;
        }

        const viewportTop = scrollMeasure.pageY;
        const viewportBottom = scrollMeasure.pageY + scrollMeasure.height;

        const popoverTopY = popoverMeasure.pageY;
        const popoverBottomY =
          popoverTopY + Math.max(popoverMeasure.height, popoverEstimatedHeight);

        const isAbove = popoverTopY < viewportTop + POPOVER_VIEWPORT_MARGIN;
        const isBelow =
          popoverBottomY > viewportBottom - POPOVER_VIEWPORT_MARGIN;

        if (!isAbove && !isBelow) {
          return;
        }

        // 把 popover 顶部对齐到视口顶部下方 POPOVER_VIEWPORT_MARGIN 处。
        // delta > 0 表示当前 popover 在视口下方，需要向下滚；delta < 0
        // 表示 popover 在视口上方，需要向上滚。
        const delta = popoverTopY - viewportTop - POPOVER_VIEWPORT_MARGIN;
        const currentOffset = scrollOffsetRef.current ?? 0;
        const nextOffset = Math.max(0, currentOffset + delta);

        scrollView.scrollTo?.({ animated: true, y: nextOffset });
      });
    });

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [
    popoverTop,
    popoverEstimatedHeight,
    popoverRef,
    scrollViewRef,
    scrollOffsetRef,
  ]);
}
