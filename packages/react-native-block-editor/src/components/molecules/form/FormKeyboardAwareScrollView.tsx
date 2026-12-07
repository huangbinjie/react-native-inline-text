import { isFunction } from 'es-toolkit';
import type { ComponentProps } from 'react';
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

import {
  AppKeyboardAwareScrollView,
  IOS_DONE_ACCESSORY_SPACE,
  KEYBOARD_BOTTOM_OFFSET,
} from "../keyboard-accessories/AppKeyboardAwareScrollView";
import { useFormInstance } from "../../../hooks/form/useFormInstance";

type FormKeyboardAwareScrollContextValue = {
  setFocusedKeyboardBottomOffset: (offset: number) => void;
};

const FormKeyboardAwareScrollContext =
  createContext<FormKeyboardAwareScrollContextValue | null>(null);

type FormKeyboardAwareScrollViewProps = ComponentProps<
  typeof AppKeyboardAwareScrollView
>;

export function FormKeyboardAwareScrollView({
  bottomOffset = KEYBOARD_BOTTOM_OFFSET + IOS_DONE_ACCESSORY_SPACE,
  children,
  ref,
  onScroll,
  ...restProps
}: FormKeyboardAwareScrollViewProps) {
  const [focusedKeyboardBottomOffset, setFocusedKeyboardBottomOffset] =
    useState(0);
  const contextValue = useMemo(() => ({ setFocusedKeyboardBottomOffset }), []);

  // 注册 ScrollView ref 到 Form 实例，供 scrollToField 使用
  const formInstance = useFormInstance();

  // 同步内容偏移到 Form：字段定位要把 measureInWindow 的**窗口坐标**换算成 scrollTo 的
  // **内容坐标**，必须有当前偏移（RN 无同步读取 contentOffset 的 API）。调用方自己的
  // onScroll 照常转发，不被吞掉。
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      formInstance.syncScrollOffset(event.nativeEvent.contentOffset.y);
      onScroll?.(event);
    },
    [formInstance, onScroll],
  );

  const setRef = useCallback(
    (node: KeyboardAwareScrollViewRef | null) => {
      if (node) {
        formInstance.registerScrollViewRef(node as unknown as ScrollView);
      }
      if (isFunction(ref)) {
        ref(node);
      } else if (ref) {
        (ref as { current: KeyboardAwareScrollViewRef | null }).current = node;
      }
    },
    [formInstance, ref],
  );

  return (
    <FormKeyboardAwareScrollContext.Provider value={contextValue}>
      <AppKeyboardAwareScrollView
        ref={setRef}
        bottomOffset={bottomOffset + focusedKeyboardBottomOffset}
        onScroll={handleScroll}
        {...restProps}
      >
        {children}
      </AppKeyboardAwareScrollView>
    </FormKeyboardAwareScrollContext.Provider>
  );
}

// 无 Provider 时的稳定 no-op：必须保持引用稳定。
// 否则会污染字段 cleanup effect 的依赖数组（NumberFieldForm/TextFieldForm），
// 导致聚焦中输入触发重渲染时 cleanup 反复重跑、错误调用 hideDoneAccessory 清空全局 Done 栏。
const NOOP_SET_KEYBOARD_OFFSET = () => {};

export function useFormKeyboardBottomOffset() {
  const context = useContext(FormKeyboardAwareScrollContext);

  return context?.setFocusedKeyboardBottomOffset ?? NOOP_SET_KEYBOARD_OFFSET;
}
