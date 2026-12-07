/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉开关动画（自 AppDrawer.tsx 拆出，行为不变）：动画值（位移 / 遮罩透明度 /
 *              modal 缩放）、派生最大高度、动画样式，以及 visible 驱动的开/关动画 effect。
 *              modal 模式走缩放 + 淡入淡出（时长 × 0.57），其余按 placement 从底部/顶部滑入滑出。
 *
 *              ⚠️ 非 modal 的关闭目标位移（±screenHeight）与时长（animationDuration）必须与
 *              下拉关闭手势（usePullToCloseGesture）一致：手势 coast 越阈后 visible 翻转，
 *              本 effect 从当前插值位置以相同参数重启，速度连续、无抖动（详见该 hook 注释）。
 */
import { useMemoizedFn } from 'ahooks';
import { useEffect, useRef } from 'react';
import {
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { runOnUISync, scheduleOnUI } from 'react-native-worklets';

export interface UseDrawerAnimationOptions {
  /** 是否显示抽屉（受控） */
  visible: boolean;
  /** 是否 modal 模式（缩放 + 淡入淡出，动画时长 × 0.57） */
  modal: boolean;
  /** 弹出位置（决定滑入滑出的方向与目标位移符号） */
  placement: 'bottom' | 'top';
  /** 屏幕高（非 modal 的位移目标） */
  screenHeight: number;
  /** 开关动画时长（毫秒） */
  animationDuration: number;
  /** 解析后的抽屉高度（null = 自适应，动画样式不写 height） */
  computedHeight: number | null;
  /** 解析后的最小高度（null = 不写） */
  computedMinHeight: number | null;
  /** 最大高度比例（派生 maxHeight） */
  maxHeightPercentage: number;
  /** 开启动画正常结束后触发；关闭、卸载或动画被打断时不触发 */
  onOpened?: () => void;
  /** 关闭动画正常结束后触发；初始隐藏、重开打断或卸载时不触发 */
  onClosed?: () => void;
}

export function useDrawerAnimation({
  visible,
  modal,
  placement,
  screenHeight,
  animationDuration,
  computedHeight,
  computedMinHeight,
  maxHeightPercentage,
  onOpened,
  onClosed,
}: UseDrawerAnimationOptions) {
  // 回调变化不应重播动画；完成时读取最新回调。
  const handleOpened = useMemoizedFn(() => onOpened?.());
  const handleClosed = useMemoizedFn(() => onClosed?.());
  const hasBeenVisible = useRef(false);

  // 动画值
  const translateY = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const modalScale = useSharedValue(0.92);

  // 抽屉高度计算
  // 注意：不要给 useDerivedValue 传 dependencies（Reanimated 4 native 端完全忽略它，
  // 只用于 web；传入会触发 dev 警告「Dependencies should only be used on the web」）。
  // worklet 的重建由 Babel/SWC 插件注入的 __closure 驱动，删掉依赖数组行为不变。
  const drawerHeight = useDerivedValue(() => {
    return screenHeight * maxHeightPercentage;
  });

  // 动画样式
  const animatedDrawerStyle = useAnimatedStyle(() => {
    if (modal) {
      return {
        transform: [
          { translateX: '-50%' },
          { translateY: '-50%' },
          { scale: modalScale.value },
        ],
        opacity: overlayOpacity.value,
        maxHeight: drawerHeight.value,
        // height 判空与 computedHeight 判空等价（usePercentScreenHeight：非 null 的 height 必解析为数字）
        height: computedHeight == null ? undefined : computedHeight,
      };
    }
    return {
      transform: [{ translateY: translateY.value }],
      maxHeight: drawerHeight.value,
      height: computedHeight == null ? undefined : computedHeight,
      minHeight: computedMinHeight == null ? undefined : computedMinHeight,
    };
  });

  const animatedOverlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  // 处理动画
  useEffect(() => {
    let active = true;
    // UI 线程完成后再回 JS；即使回调已排队，关闭/重开/卸载也会让旧会话失效。
    const notifyOpened = () => {
      if (active && visible) {
        handleOpened();
      }
    };
    const onOpenAnimationEnd = (finished?: boolean) => {
      'worklet';
      if (finished) {
        runOnJS(notifyOpened)();
      }
    };
    const notifyClosed = () => {
      if (active && !visible && hasBeenVisible.current) {
        hasBeenVisible.current = false;
        handleClosed();
      }
    };
    const onCloseAnimationEnd = (finished?: boolean) => {
      'worklet';
      if (finished) runOnJS(notifyClosed)();
    };
    const from = placement === 'top' ? -screenHeight : screenHeight;

    // modal 模式动画更快（缩放 + 淡入/淡出），其余保持原时长
    const modalDuration = animationDuration * 0.57;

    if (visible) {
      hasBeenVisible.current = true;
      if (modal) {
        // 模态弹框：缩放 + 淡入
        // eslint-disable-next-line react-hooks/immutability
        modalScale.value = 0.92;
        // eslint-disable-next-line react-hooks/immutability
        overlayOpacity.value = 0;
        modalScale.value = withTiming(
          1,
          { duration: modalDuration },
          onOpenAnimationEnd,
        );
        overlayOpacity.value = withTiming(1, {
          duration: modalDuration,
        });
      } else {
        // 底部/顶部抽屉：从底部/顶部滑入
        // eslint-disable-next-line react-hooks/immutability
        translateY.value = from;

        overlayOpacity.value = 0;
        translateY.value = withTiming(
          0,
          { duration: animationDuration },
          onOpenAnimationEnd,
        );
        overlayOpacity.value = withTiming(1, {
          duration: animationDuration,
        });
      }
    } else {
      const duration = modal ? modalDuration : animationDuration;
      const close = () => {
        'worklet';
        if (modal) {
          modalScale.value = withTiming(
            0.92,
            { duration },
            onCloseAnimationEnd,
          );
        } else {
          translateY.value = withTiming(
            from,
            { duration },
            onCloseAnimationEnd,
          );
        }
        overlayOpacity.value = withTiming(0, { duration });
      };

      // Close before work queued by the portal commit can delay the first frame.
      if (hasBeenVisible.current) {
        runOnUISync(close);
      } else {
        scheduleOnUI(close);
      }
    }

    return () => {
      active = false;
    };
  }, [
    visible,
    handleOpened,
    handleClosed,
    animationDuration,
    modal,
    modalScale,
    overlayOpacity,
    placement,
    screenHeight,
    translateY,
  ]);

  return { translateY, animatedDrawerStyle, animatedOverlayStyle };
}
