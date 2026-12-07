/**
 * @author zhengzhu
 * @date 2026-11-06
 * @description sticky header 下拉浮层的视觉 y 锚点。Fabric iOS 下 stickyHeaderIndices
 *              节点的 measureInWindow 不含 sticky transform 补偿，y 随滚动变负
 *              （RN #51911）；而 header 钉住后视觉位置本就恒定，故首次用宿主滚动偏移
 *              校正一次并锁定为稳态锚点，后续展开直接复用——多次滚动、弹层内滚动选中、
 *              列表回顶都不会让浮层累积偏移。仅 trigger 自身布局真变化时才重建锚点。
 */
import { useMemoizedFn } from 'ahooks';
import { useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';

export function useStickyVisualY() {
  const steadyYRef = useRef<number | null>(null);
  const lastLayoutRef = useRef<string | null>(null);

  const resolve = useMemoizedFn(
    (
      rawY: number,
      scrollOffsetRef: { current: number } | undefined,
      screenHeight: number,
    ) => {
      if (!scrollOffsetRef) {
        return rawY;
      }

      if (steadyYRef.current != null) {
        return steadyYRef.current;
      }

      const corrected = rawY + scrollOffsetRef.current;
      // 补偿越过窗口 = 测量已含 sticky 补偿 / 滚动偏移缓存残留，退回原始测量值
      const steady = corrected <= screenHeight ? corrected : rawY;
      steadyYRef.current = steady;
      return steady;
    },
  );

  /** 只在 trigger 自身布局真变化时让锚点失效：展开箭头切换等重渲染不误清 */
  const onLayout = useMemoizedFn((event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    const signature = `${x}:${y}:${width}:${height}`;

    if (lastLayoutRef.current != null && lastLayoutRef.current !== signature) {
      steadyYRef.current = null;
    }
    lastLayoutRef.current = signature;
  });

  return { resolve, onLayout };
}
