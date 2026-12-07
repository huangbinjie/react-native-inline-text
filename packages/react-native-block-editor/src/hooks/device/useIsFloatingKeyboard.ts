import { useEffect, useState } from 'react';
import { Keyboard, useWindowDimensions } from 'react-native';

/** 键盘宽度低于屏幕宽的此比例 → 判定为浮动小键盘（远小于全宽） */
const FLOATING_KEYBOARD_WIDTH_RATIO = 0.8;

/**
 * 检测当前键盘是否为 iPad 浮动小键盘（如 9 宫格数字键盘）。
 * 浮动键盘宽度远小于屏幕宽（贴边正常键盘宽度 ≈ 屏幕宽），据此区分。
 * 键盘关闭时（endCoordinates.width === 0）重置为 false。
 * useWindowDimensions 响应 iPad 横竖屏旋转。
 */
export const useIsFloatingKeyboard = (): boolean => {
  const { width: screenWidth } = useWindowDimensions();
  const [isFloating, setIsFloating] = useState(false);

  useEffect(() => {
    const subscription = Keyboard.addListener(
      'keyboardWillChangeFrame',
      event => {
        const keyboardWidth = event.endCoordinates.width;
        if (keyboardWidth === 0) {
          setIsFloating(false);
          return;
        }
        setIsFloating(
          keyboardWidth < screenWidth * FLOATING_KEYBOARD_WIDTH_RATIO,
        );
      },
    );
    return () => subscription.remove();
  }, [screenWidth]);

  return isFloating;
};
