import { isFunction } from 'es-toolkit';
import { ReactNode, Ref, useCallback, useRef } from 'react';
import {
  Pressable,
  PressableProps,
  type PressableStateCallbackType,
  type ViewInstance,
} from 'react-native';

export interface AppPressableProps extends PressableProps {
  children?: ReactNode;
  pressedOpacity?: number;
  ref?: Ref<ViewInstance>;
}

export function AppPressable({
  children,
  pressedOpacity = 0.5,
  style,
  onPress,
  onPressIn,
  onPressOut,
  ref,
  ...restProps
}: AppPressableProps) {
  /**
   * Pressable 的一次手势生命周期可能在 Fabric iOS 下收到重复 onPress，但不会重新触发
   * onPressIn。这里按手势生命周期收敛事件，而不是用时间窗/防抖：下一次真实 onPressIn
   * 才开启下一次动作，因而不会吞掉用户稍后进行的合法快速点击。
   */
  const pressStateRef = useRef({
    handled: false,
    inGesture: false,
  });

  const handlePressIn = useCallback(
    (event: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) => {
      pressStateRef.current = { handled: false, inGesture: true };
      onPressIn?.(event);
    },
    [onPressIn],
  );

  const handlePress = useCallback(
    (event: Parameters<NonNullable<PressableProps['onPress']>>[0]) => {
      if (pressStateRef.current.inGesture) {
        if (pressStateRef.current.handled) {
          return;
        }
        pressStateRef.current.handled = true;
      }
      return onPress?.(event);
    },
    [onPress],
  );

  const resolveStyle = useCallback(
    (state: PressableStateCallbackType) => {
      const baseStyle = isFunction(style) ? style(state) : style;

      return [
        baseStyle,
        state.pressed && pressedOpacity !== 1 && { opacity: pressedOpacity },
      ];
    },
    [pressedOpacity, style],
  );

  return (
    <Pressable
      ref={ref}
      style={resolveStyle}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={onPressOut}
      {...restProps}
    >
      {children}
    </Pressable>
  );
}
