/**
 * @author OpenAI Codex <codex@openai.com>
 * @date 2026-11-03
 * @description 可变高虚拟列表选中项定位；复用菜单的实测恢复逻辑，不猜行高、不使用计时器。
 */
import { useMemoizedFn } from 'ahooks';
import { type RefObject, useEffect, useRef } from 'react';
import type { FlatList } from 'react-native';

interface SelectedItemScrollOptions<T> {
  listRef: RefObject<FlatList<T> | null>;
  ready: boolean;
  selectedItemIndex: number;
  viewPosition?: number;
  animated?: boolean;
  itemCount: number;
  getHeaderHeight?: () => number;
}

export function useSelectedItemScroll<T>({
  listRef,
  ready,
  selectedItemIndex,
  viewPosition,
  animated = false,
  itemCount,
  getHeaderHeight,
}: SelectedItemScrollOptions<T>) {
  const layoutReadyRef = useRef(false);
  const targetRef = useRef<{ index: number; pending: boolean } | null>(null);

  const tryScrollToSelected = useMemoizedFn(() => {
    const target = targetRef.current;
    if (
      !ready ||
      !layoutReadyRef.current ||
      !listRef.current ||
      !target?.pending ||
      target.index !== selectedItemIndex ||
      target.index >= itemCount
    )
      return;

    // scrollToIndex 的失败回调是同步的；先清 pending，失败时再置回，成功后不再抢用户滚动。
    target.pending = false;
    if (target.index === 0 && !viewPosition) {
      // 首行选中仍从 header 开始，不能把轻头跳掉。
      listRef.current.scrollToOffset({ offset: 0, animated });
    } else {
      listRef.current.scrollToIndex({
        index: target.index,
        animated,
        ...(viewPosition !== undefined ? { viewPosition } : {}),
      });
    }
  });

  useEffect(() => {
    targetRef.current =
      ready && selectedItemIndex >= 0
        ? { index: selectedItemIndex, pending: true }
        : null;
    tryScrollToSelected();
  }, [ready, selectedItemIndex, viewPosition, animated, tryScrollToSelected]);

  const handleScrollToIndexFailed = useMemoizedFn(
    (info: { index: number; averageItemLength: number }) => {
      const target = targetRef.current;
      if (!ready || !target || target.index !== info.index) return;
      target.pending = true;
      // 只用 RN 已测行的平均值接近未挂载目标，不伪造可变高度的 getItemLayout。
      // 接近后由新 cell onLayout / contentSize / scroll 事件重试精确 scrollToIndex；无 timer。
      listRef.current?.scrollToOffset({
        offset:
          (getHeaderHeight?.() ?? 0) + info.averageItemLength * info.index,
        animated: false,
      });
    },
  );

  const handleLayout = useMemoizedFn(() => {
    layoutReadyRef.current = true;
    tryScrollToSelected();
  });

  return { tryScrollToSelected, handleLayout, handleScrollToIndexFailed };
}
