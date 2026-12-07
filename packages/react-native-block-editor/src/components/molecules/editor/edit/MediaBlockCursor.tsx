/**
 * MediaBlockCursor — 非文本块侧边的光标指示器。
 *
 * 在 shared hidden TextInput 获焦后渲染，显示在块的左/右边缘。
 * 通过原生布局撑满所在块的高度。
 *
 * 光标会以 530ms 周期闪烁（与 iOS 原生 caret 同节奏），模拟真实文本光标。
 * 块被选中后由宿主隐藏此 cursor，仅展示选中边框。
 */
import React, { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';

interface MediaBlockCursorProps {
  side?: 'left' | 'right';
}

export function MediaBlockCursor({ side = 'right' }: MediaBlockCursorProps) {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    // 闪烁动画：opacity 1 → 0 → 1，周期 530ms（与 iOS 原生 caret 同节奏）
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          duration: 530,
          easing: Easing.linear,
          toValue: 0,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          duration: 530,
          easing: Easing.linear,
          toValue: 1,
          useNativeDriver: true,
        }),
      ]),
    );

    blink.start();

    return () => {
      blink.stop();
      opacity.setValue(1);
    };
  }, [opacity]);

  const positionStyle = side === 'left' ? { left: -3 } : { right: -3 };

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        ...positionStyle,
        top: 0,
        bottom: 0,
        width: 2,
        borderRadius: 1,
        backgroundColor: '#3379F7',
        opacity,
      }}
    />
  );
}
