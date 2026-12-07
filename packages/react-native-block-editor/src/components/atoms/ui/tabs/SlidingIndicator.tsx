import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { INDICATOR_SLIDE_DURATION_MS } from './tabsConstants';

const SLIDE_EASING = Easing.out(Easing.cubic);

export interface SlidingIndicatorProps {
  /** 目标水平位置（相对 tab bar 容器内容区，由父组件从 active tab 的 layout 测量提供） */
  x: number;
  /** 目标宽度（active tab 的宽度） */
  width: number;
  /** 滑块背景色 */
  backgroundColor: string;
  /** 圆角 */
  radius: number;
  /** 静态定位/外形样式（如 position absolute、top/bottom），可覆盖默认颜色和圆角；动态 translateX/width 由内部接管 */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * 滑动指示器（segmented 药丸 / underline 横线共用），独立组件。
 *
 * 机制（晚于文字变黑、只启动一次动画、保持圆角稳定）：
 * - 焦点几何（坐标 x + 长度 width）各经 `useDeferredValue` 降级：急迫 commit（文字变黑 +
 *   内容挂载）滑块读旧几何、不动；落定后 React 低优先级 deliver 新几何 → 此时才无脑启动
 *   一次位置 + 宽度动画。两者统一使用 JS 驱动，因为 native driver 不支持 width，且同一个
 *   Animated.View 混用两种驱动会把 width 一起提升到 native。宽度直接变化而不是 scaleX，
 *   保证圆角不会随着 Tab 宽度变形。
 * - 两条 timing 都从当前值直接滑到目标值，左缘/右缘随同一节奏平滑 morph。
 * - deferred 追踪最新目标：快速连点天然合并为一次动画到最新焦点。
 * - 保留的最小护栏：首帧（首个有效 width>0）直接定位不播动画、width<=0 跳过、
 *   finished 回调同步 JS 侧值（防陈旧值）、cleanup stop。
 */
export function SlidingIndicator({
  x,
  width,
  backgroundColor,
  radius,
  style,
  testID,
}: SlidingIndicatorProps) {
  // 位移与实际宽度分开动画，避免 scaleX 把圆角横向拉伸。
  const [motion] = useState(() => ({
    translateX: new Animated.Value(0),
    width: new Animated.Value(0),
  }));
  const initializedRef = useRef(false);

  // 焦点几何（坐标+长度）经 useDeferredValue 降级：落定后才拿到新值、才动画
  const deferredX = useDeferredValue(x);
  const deferredWidth = useDeferredValue(width);

  useLayoutEffect(() => {
    if (deferredWidth <= 0) {
      return;
    }

    if (!initializedRef.current) {
      // 首个有效几何：直接定位，不播放动画。
      initializedRef.current = true;
      motion.translateX.setValue(deferredX);
      motion.width.setValue(deferredWidth);
      return;
    }

    // 收到新焦点几何：位置和宽度统一使用 JS 驱动，避免同一节点混用两种 driver。
    const animation = Animated.parallel([
      Animated.timing(motion.translateX, {
        toValue: deferredX,
        duration: INDICATOR_SLIDE_DURATION_MS,
        easing: SLIDE_EASING,
        useNativeDriver: false,
      }),
      Animated.timing(motion.width, {
        toValue: deferredWidth,
        duration: INDICATOR_SLIDE_DURATION_MS,
        easing: SLIDE_EASING,
        useNativeDriver: false,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) {
        // 动画收敛后同步 JS 侧值为目标（此后 props 重应用读到的即正确值）
        motion.translateX.setValue(deferredX);
        motion.width.setValue(deferredWidth);
      }
    });
    return () => {
      animation.stop();
    };
  }, [deferredX, deferredWidth, motion]);

  return (
    <Animated.View
      testID={testID}
      style={[
        { backgroundColor, borderRadius: radius },
        style,
        {
          width: motion.width,
          transform: [{ translateX: motion.translateX }],
        },
      ]}
    />
  );
}
