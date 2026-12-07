import type { ComponentProps } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { IS_IOS } from "../../../constants/platform";

import { DONE_KEYBOARD_ACCESSORY_VISIBLE_HEIGHT } from './DoneKeyboardAccessory';

const KEYBOARD_BOTTOM_OFFSET = 16;
const IOS_DONE_ACCESSORY_SPACE = IS_IOS
  ? DONE_KEYBOARD_ACCESSORY_VISIBLE_HEIGHT
  : 0;
/** 键盘/Done 栏与聚焦输入框之间的额外呼吸空间（输入框下方留白） */
const IOS_DONE_ACCESSORY_EXTRA_CLEARANCE = IS_IOS ? 16 : 0;

export type AppKeyboardAwareScrollViewProps = ComponentProps<
  typeof KeyboardAwareScrollView
>;

/**
 * 通用键盘感知滚动容器：内置 iOS Done accessory 底部避让 + handled 持久点击，
 * 统一收口 `bottomOffset` / `extraKeyboardSpace` / `keyboardShouldPersistTaps` 等重复配置。
 *
 * - 非表单场景：直接复用即可（替代原先散落在各页面的 KeyboardAwareScrollView 样板）。
 * - 表单场景：请用 `FormKeyboardAwareScrollView`（在其之上注册 ScrollView ref + 字段焦点偏移 context）。
 *
 * 其余 props（style / contentContainerStyle / showsVerticalScrollIndicator / bounces 等）
 * 经 ...restProps 透传；keyboardDismissMode 默认 'none'，可按需覆盖为 'interactive' / 'on-drag'。
 */
export function AppKeyboardAwareScrollView({
  bottomOffset = KEYBOARD_BOTTOM_OFFSET + IOS_DONE_ACCESSORY_SPACE,
  extraKeyboardSpace = IOS_DONE_ACCESSORY_SPACE,
  keyboardShouldPersistTaps = 'handled',
  keyboardDismissMode = 'none',
  ref,
  ...restProps
}: AppKeyboardAwareScrollViewProps) {
  return (
    <KeyboardAwareScrollView
      ref={ref}
      bottomOffset={bottomOffset}
      extraKeyboardSpace={extraKeyboardSpace}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      keyboardDismissMode={keyboardDismissMode}
      {...restProps}
    />
  );
}

export {
  KEYBOARD_BOTTOM_OFFSET,
  IOS_DONE_ACCESSORY_SPACE,
  IOS_DONE_ACCESSORY_EXTRA_CLEARANCE,
};
