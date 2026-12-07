/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉键盘/触摸处理器（AppDrawer / FullScreenDrawer 共享）。
 *
 *              三个 handler 的职责（两个抽屉此前各写一份，语义需完全一致）：
 *              - `handleDrawerTouch`：抽屉内外层的触摸兜底 —— 阻止触摸事件冒泡到外层
 *                遮罩，避免一次点击触发多个 onClose（抽屉可嵌套，如设置抽屉里的 Select
 *                子抽屉）。
 *              - `handleDrawerTouchStart`：`dismissKeyboardOnTouch` 时点击抽屉内部收起键盘；
 *                点到「当前聚焦输入框自身」时跳过（与 capture 同一策略），避免 iOS
 *                「键盘先收起又被原生抬起」的闪烁。
 *              - `handleBodyTouchCapture`：挂在 `onStartShouldSetResponderCapture`，
 *                点击 body 任意位置（含子组件）时 blur 当前聚焦输入框，从而触发受控
 *                input 的 onBlur 回写。复用 `blurActiveInputUnlessTouchOnIt`
 *                （短路顺序：全局禁用 → 点在输入框自身 → 才 blur），恒返回 false
 *                不接管 responder。
 */
import { useCallback } from 'react';
import { type GestureResponderEvent, Keyboard } from 'react-native';

import {
  blurActiveInputUnlessTouchOnIt,
  isTouchOnActiveInput,
} from "../../../utils/platform/isTouchOnActiveInput";

export interface DrawerTouchHandlers {
  /** 阻止冒泡到外层遮罩（抽屉最外层 onTouchEnd） */
  handleDrawerTouch: (e: { stopPropagation: () => void }) => void;
  /** 点击抽屉内部时是否收起键盘（onTouchStart） */
  handleDrawerTouchStart: (e: GestureResponderEvent) => void;
  /** 捕获阶段 blur 当前输入（onStartShouldSetResponderCapture，恒返回 false） */
  handleBodyTouchCapture: (e: GestureResponderEvent) => boolean;
}

export interface UseDrawerKeyboardHandlersOptions {
  /** 点击抽屉内部时是否允许收起键盘 */
  dismissKeyboardOnTouch: boolean;
}

export function useDrawerKeyboardHandlers({
  dismissKeyboardOnTouch,
}: UseDrawerKeyboardHandlersOptions): DrawerTouchHandlers {
  const handleDrawerTouch = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
    },
    [],
  );

  const handleDrawerTouchStart = useCallback(
    (e: GestureResponderEvent) => {
      if (!dismissKeyboardOnTouch) {
        return;
      }
      // 点在了当前已聚焦的输入框自身上 → 不收键盘，避免键盘先收起又被原生抬起的闪烁
      if (isTouchOnActiveInput(e)) {
        return;
      }
      Keyboard.dismiss();
    },
    [dismissKeyboardOnTouch],
  );

  const handleBodyTouchCapture = useCallback(
    (e: GestureResponderEvent) => blurActiveInputUnlessTouchOnIt(e),
    [],
  );

  return { handleDrawerTouch, handleDrawerTouchStart, handleBodyTouchCapture };
}
