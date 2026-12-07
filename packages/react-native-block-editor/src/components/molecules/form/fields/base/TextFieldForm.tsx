import { useBoolean } from 'ahooks';
import { isString } from 'es-toolkit';
import React, { useCallback, useMemo } from 'react';
import { BlurEvent } from 'react-native';
import { TextInputProps } from 'react-native-paper';

import {
  AppTextInput,
  type AppTextInputProps,
} from "../../../../atoms/ui/AppTextInput";
import { useDoneKeyboardAccessory } from "../../../../../store";
import { sizes } from "../../../../../themes/appTheme";
import {
  ValidationRules,
  ValidationTiming,
} from "../../../../../utils/data/validation/formValidation";

import { useFormKeyboardBottomOffset } from '../../FormKeyboardAwareScrollView';
import { FormFieldContainer } from './FormFieldContainer';
import {
  ClearIconButton,
  useAutoEllipsize,
  useFieldLabel,
  useFormField,
} from './useFormField';

export interface TextFieldFormProps
  extends
    Omit<TextInputProps, 'onChange' | 'value' | 'error' | 'left' | 'right'>,
    Pick<
      AppTextInputProps,
      | 'multilineInputPaddingHorizontal'
      | 'multilineInputPaddingVertical'
      | 'bottomSlot'
      | 'alwaysFloatLabel'
    > {
  name: string;
  keyboardBottomOffset?: number;
  disabled?: boolean;
  numberOfLines?: number;
  rules?: ValidationRules<string>;
  validationTiming?: ValidationTiming;
  before?: (text: string, prevValue: string) => string;
  /** Notifies user input after the form value has been updated. */
  onValueChange?: (value: string) => void;
  after?: (value: unknown) => unknown;
  formatDisplay?: (value: string) => string;
  autoEllipsize?: boolean;
  inputSlot?: React.ReactNode;
  renderInput?: (props: AppTextInputProps) => React.ReactNode;
  clearable?: boolean;
  errorPlaceholder?: string;
  /** 无错误时显示在字段底部，报错时由错误文案替换 */
  helperText?: string;
  /** 前置插槽：输入框左侧的任意 ReactNode */
  leftSlot?: React.ReactNode;
  /** 后置插槽：输入框右侧的任意 ReactNode（clearable 为 true 时自动追加清除按钮） */
  rightSlot?: React.ReactNode;
  /** 字段标签文本，传入字符串时自动根据 rules.required 显示红色星号 */
  label?: string;
  /** 覆盖必填星号的显示：true 强制显示，false 强制隐藏，不传则根据 rules.required 自动推断 */
  requiredMark?: boolean;
  /** 底部行右侧插槽，与错误提示共用一行；内容由上层组件注入 */
  bottomRightSlot?: React.ReactNode;
  /** 底部提示与插槽的排列，默认两端对齐；start 为紧邻左对齐。 */
  bottomRowAlignment?: 'between' | 'start';
  /**
   * 不把 maxLength 下发原生输入框（maxLength 仍用于 rules 校验上限展示）。
   * 默认随 `multiline`：多行默认 true——iOS 受控多行 + maxLength 每键触发原生截断/文本重设，
   * 是打字卡顿的已知放大器，上限由 `rules.max` 在提交时承担（超限提交时飘红，计数展示由
   * 上层经 `bottomRightSlot` 注入）；单行默认 false——保留原生硬截断（验证码/电话格式化
   * 等依赖钳制的输入不受影响）。显式传 true/false 均可覆盖默认。
   */
  disableNativeMaxLength?: boolean;
}

function TextFieldFormComponent(props: TextFieldFormProps) {
  const {
    name,
    keyboardBottomOffset,
    rules,
    validationTiming,
    before,
    after,
    formatDisplay,
    autoEllipsize = true,
    inputSlot,
    renderInput = renderDefaultInput,
    errorPlaceholder = ' ',
    helperText,
    clearable = true,
    disabled = false,
    numberOfLines: numberOfLinesProp,
    multiline = false,
    style,
    leftSlot,
    rightSlot,
    label,
    requiredMark,
    bottomRightSlot,
    bottomRowAlignment,
    // 默认随 multiline：多行关原生 maxLength（卡顿放大器），单行保留原生截断；显式传值覆盖
    disableNativeMaxLength = multiline,
    maxLength,
    onBlur: consumerOnBlur,
    onFocus: consumerOnFocus,
    onValueChange,
    ...restProps
  } = props;

  // 多行时不给 numberOfLines 单行默认值（避免把 1 透传给原生；iOS 不影响高度但语义正确）
  const numberOfLines = numberOfLinesProp ?? (multiline ? undefined : 1);

  // 验证 + 错误解析（定位/转换由 FormFieldContainer 统一处理）
  const { formInstance, field, hasError, errorMessage } = useFormField<string>({
    name,
    rules,
    validationTiming,
    inputType: 'string',
  });

  const [
    isFocused,
    { setTrue: setIsFocusedTrue, setFalse: setIsFocusedFalse },
  ] = useBoolean(false);
  const setFocusedKeyboardBottomOffset = useFormKeyboardBottomOffset();
  const { show: showDoneAccessory, hide: hideDoneAccessory } =
    useDoneKeyboardAccessory();

  // 从 FieldRef 读取最新的 inputBefore（通过 getter 始终获取最新函数）
  const handleInputChange = React.useCallback(
    <T extends string>(text: string, handleChange: (value: T) => void) => {
      // 仅在存在 manual 错误时才走 clearError：无错时 setFieldMeta 也会生成新的
      // field store 状态对象并通知全部订阅者（Form dirty 深比较等），受控输入每键
      // 白付一次通知 + 订阅方重算
      if (field.state.meta.errorMap?.manual) {
        formInstance.clearError(name);
      }

      const inputBefore = formInstance.getFieldRef(name)?.inputBefore;
      const value = inputBefore
        ? inputBefore(text, String(field.state.value || ''))
        : text;
      handleChange(value as T);
      onValueChange?.(value);
    },
    [
      formInstance,
      name,
      field.state.value,
      field.state.meta.errorMap,
      onValueChange,
    ],
  );

  const handleClear = useCallback(() => {
    field.handleChange('');
  }, [field]);

  const handleFocus = useCallback(
    (e: unknown) => {
      setIsFocusedTrue();
      setFocusedKeyboardBottomOffset(
        keyboardBottomOffset ?? DEFAULT_KEYBOARD_BOTTOM_OFFSET,
      );
      // 多行 Done 由 AppTextInput 统一处理；这里仅补数字键盘附件。
      if (NUMERIC_KEYBOARD_TYPES.includes(props.keyboardType)) {
        showDoneAccessory('Done');
      }
      consumerOnFocus?.(e as never);
    },
    [
      keyboardBottomOffset,
      consumerOnFocus,
      setFocusedKeyboardBottomOffset,
      setIsFocusedTrue,
      showDoneAccessory,
      props.keyboardType,
    ],
  );

  const handleBlur = useCallback(
    (e: BlurEvent) => {
      setIsFocusedFalse();
      setFocusedKeyboardBottomOffset(0);
      hideDoneAccessory();
      // 失焦时自动 trim 两端不可见字符（禁用字段跳过）
      if (!disabled) {
        const currentValue = (field.state.value as string) || '';
        const trimmed = currentValue.trim();
        if (trimmed !== currentValue) {
          field.handleChange(trimmed as never);
        }
      }
      field.handleBlur();
      consumerOnBlur?.(e);
    },
    [
      field,
      consumerOnBlur,
      setFocusedKeyboardBottomOffset,
      disabled,
      setIsFocusedFalse,
      hideDoneAccessory,
    ],
  );

  React.useEffect(
    () => () => {
      if (isFocused) {
        setFocusedKeyboardBottomOffset(0);
        hideDoneAccessory();
      }
    },
    [isFocused, setFocusedKeyboardBottomOffset, hideDoneAccessory],
  );

  const formattedValue = useMemo(() => {
    const rawValue = (field.state.value as string) || '';
    return formatDisplay ? formatDisplay(rawValue) : rawValue;
  }, [field.state.value, formatDisplay]);

  const { displayValue, handleInputLayout } = useAutoEllipsize(
    formattedValue,
    isFocused,
    autoEllipsize,
  );

  const { renderedLabel, showAsterisk } = useFieldLabel({
    label,
    requiredMark,
    rules,
    hasError,
    isFocused,
  });

  // 后置插槽：rightSlot 优先，否则 clearable 时用 ClearIconButton
  const effectiveRightSlot =
    rightSlot ||
    (clearable && field.state.value && !disabled ? (
      <ClearIconButton onPress={handleClear} />
    ) : null);

  return (
    <FormFieldContainer
      errorPlaceholder={errorPlaceholder}
      helperText={helperText}
      errorMessage={errorMessage}
      hasError={hasError}
      inputBefore={before}
      name={name}
      onLayout={autoEllipsize ? handleInputLayout : undefined}
      submitAfter={after ?? trimStringSubmitAfter}
      bottomRightSlot={bottomRightSlot}
      bottomRowAlignment={bottomRowAlignment}
    >
      {inputSlot}
      {renderInput({
        disabled,
        error: hasError,
        label: renderedLabel,
        requiredMark: showAsterisk,
        leftSlot,
        multiline,
        numberOfLines,
        onBlur: handleBlur,
        onChangeText: text => handleInputChange(text, field.handleChange),
        onFocus: handleFocus,
        rightSlot: effectiveRightSlot,
        style,
        value: displayValue,
        // 原生不限长时 maxLength 仅供 rules 上限展示，上限由 rules.max 在提交时校验
        // （默认仅多行关闭：iOS 受控 multiline + maxLength 每键原生截断重设，卡顿放大器）
        maxLength: disableNativeMaxLength ? undefined : maxLength,
        ...restProps,
      })}
    </FormFieldContainer>
  );
}

function renderDefaultInput(props: AppTextInputProps) {
  return <AppTextInput {...props} />;
}

export const TextFieldForm = React.memo(TextFieldFormComponent);

const DEFAULT_KEYBOARD_BOTTOM_OFFSET = sizes.md;

/**
 * 默认 submitAfter：trim 两端空白，空串转 undefined。
 * 文本类字段（TextFieldForm / EmailFieldForm / PasswordFieldForm 等）未传 `after` 时自动应用，
 * 免除调用方在每个 onSubmit 处手写 `values.x.trim() || undefined`。
 * 业务自带 `after`（如 PhoneFieldForm 的 E.164）会覆盖此默认。
 */
const trimStringSubmitAfter = (value: unknown) =>
  isString(value) ? value.trim() || undefined : value;

const NUMERIC_KEYBOARD_TYPES: readonly TextInputProps['keyboardType'][] = [
  'numeric',
  'number-pad',
  'decimal-pad',
  'phone-pad',
];
