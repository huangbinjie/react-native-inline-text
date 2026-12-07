import { isBoolean } from 'es-toolkit';
import { useAtomValue } from 'jotai';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Insets, LayoutChangeEvent } from 'react-native';

import { useField } from '@tanstack/react-form';

import { CloseLineIcon } from "../../../../atoms/icons/CloseLineIcon";
import { AppIconButton } from "../../../../atoms/ui/AppIconButton";
import { Typography } from "../../../../atoms/ui/Typography";
import {
  externalErrorsAtom,
  useFormInstance,
} from "../../../../../hooks/form/useFormInstance";
import { colors } from "../../../../../themes/appTheme";
import { text } from "../../../../../themes/designTheme";
import {
  ValidationRules,
  ValidationTiming,
  createTanStackFormValidators,
} from "../../../../../utils/data/validation/formValidation";

const APPROX_CHAR_WIDTH = 15 * 0.53;
const INPUT_HORIZONTAL_PADDING = 12 * 2;
const ELLIPSIS = '…';

// ─── isRequiredFromRules ──────────────────────────────────────

export function isRequiredFromRules<T>(rules?: ValidationRules<T>): boolean {
  if (rules?.required == null) return false;
  return isBoolean(rules.required) ? rules.required : rules.required.value;
}

// ─── useFormField ─────────────────────────────────────────────

export interface UseFormFieldOptions<T> {
  name: string;
  rules?: ValidationRules<T>;
  validationTiming?: ValidationTiming;
  inputType: 'string' | 'number';
}

/**
 * field 的结构化契约 — TS4058 根治：@tanstack/react-form 的 ReactFieldApi 接口
 * 未从包导出（dist/esm/useField 模块私有），hook 推断返回类型在 declaration emit
 * （composite `tsc -b`）时无法命名。此处按实际外部消费面显式声明契约（value 经
 * 泛型 T 携带，meta 保守声明）；上游导出 ReactFieldApi 后可切回
 * `ReturnType<typeof useField>` 恢复完整类型。
 */
export interface FormFieldBinding<T> {
  state: {
    value: T;
    meta: {
      errors: unknown[];
      errorMap: Record<string, unknown> | undefined;
    };
  };
  handleChange: (value: T) => void;
  handleBlur: () => void;
}

export interface UseFormFieldResult<T> {
  formInstance: ReturnType<typeof useFormInstance>;
  field: FormFieldBinding<T>;
  hasError: boolean;
  errorMessage: string | undefined;
}

/**
 * 表单字段验证 hook — 只负责验证 + 错误解析。
 *
 * 定位、inputBefore/submitAfter/snapshotNormalize 注册由 FormFieldContainer 统一处理。
 */
export function useFormField<T>(
  options: UseFormFieldOptions<T>,
): UseFormFieldResult<T> {
  const { name, rules, validationTiming, inputType } = options;
  const { t } = useTranslation();
  const formInstance = useFormInstance();

  const validators = useMemo(
    () =>
      createTanStackFormValidators(
        t,
        rules,
        inputType,
        validationTiming,
        formInstance?.validationTiming,
      ),
    [formInstance, inputType, rules, t, validationTiming],
  );

  const field = useField({
    form: formInstance.form,
    name,
    validators,
  });

  const externalErrors = useAtomValue(externalErrorsAtom);
  const externalError = externalErrors[name];
  const manualError = (
    field.state.meta.errorMap as Record<string, unknown> | undefined
  )?.manual;

  const hasError =
    !!externalError || !!manualError || !!field.state.meta.errors.length;

  const errorMessage =
    externalError || manualError || field.state.meta.errors[0];

  return {
    formInstance,
    // 断言到显式契约（见 FormFieldBinding 注释）；转换点集中在此一处
    field: field as unknown as UseFormFieldResult<T>['field'],
    hasError,
    errorMessage: errorMessage as string | undefined,
  };
}

// ─── useAutoEllipsize ─────────────────────────────────────────

export function useAutoEllipsize(
  formattedValue: string,
  isFocused: boolean,
  autoEllipsize: boolean,
) {
  const [inputWidth, setInputWidth] = useState(0);

  const handleInputLayout = useCallback((e: LayoutChangeEvent) => {
    setInputWidth(e.nativeEvent.layout.width);
  }, []);

  const displayValue = useMemo(() => {
    if (isFocused || !autoEllipsize || inputWidth <= 0) {
      return formattedValue;
    }
    const availableWidth = inputWidth - INPUT_HORIZONTAL_PADDING;
    if (availableWidth <= 0) {
      return formattedValue;
    }
    const maxChars = Math.floor(availableWidth / APPROX_CHAR_WIDTH);
    if (formattedValue.length <= maxChars) {
      return formattedValue;
    }
    return `${formattedValue.slice(0, Math.max(0, maxChars - 1)).trimEnd()}${ELLIPSIS}`;
  }, [autoEllipsize, formattedValue, inputWidth, isFocused]);

  return { displayValue, handleInputLayout };
}

// ─── 清除按钮（共享组件）─────────────────────────────────────────

export function ClearIconButton({
  onPress,
  ...restProps
}: {
  onPress: () => void;
  accessibilityLabel?: string;
  hitSlop?: Insets;
}) {
  return (
    <AppIconButton
      {...restProps}
      icon={CloseLineIcon}
      size="xs"
      onPress={onPress}
      variant="contained"
      containerColor={colors.shades[100]}
    />
  );
}

// ─── useFieldLabel ─────────────────────────────────────────────

interface UseFieldLabelOptions<T = unknown> {
  label?: string;
  labelTextStyle?: React.ComponentProps<typeof Typography>['style'];
  requiredMark?: boolean;
  rules?: ValidationRules<T>;
  hasError: boolean;
  isFocused: boolean;
}

/**
 * 字段标签渲染 hook — 统一 TextFieldForm / NumberFieldForm 的标签 + 必填星号逻辑。
 *
 * 返回 renderedLabel（ReactNode）和 showAsterisk（boolean）。
 */
export function useFieldLabel<T = unknown>({
  label,
  labelTextStyle,
  requiredMark,
  rules,
  hasError,
  isFocused,
}: UseFieldLabelOptions<T>) {
  const showAsterisk = label
    ? (requiredMark ?? isRequiredFromRules(rules))
    : false;

  const renderedLabel = useMemo(() => {
    if (!label) return undefined;
    const labelColor = hasError
      ? colors.red[800]
      : isFocused
        ? text.title
        : text.secondary;
    return (
      <Typography
        variant="body3"
        weight="lg"
        color={labelColor}
        style={labelTextStyle}
      >
        {label}
        {showAsterisk && (
          <Typography variant="body3" weight="lg" color={colors.red[800]}>
            {' *'}
          </Typography>
        )}
      </Typography>
    );
  }, [label, labelTextStyle, showAsterisk, hasError, isFocused]);

  return { renderedLabel, showAsterisk };
}
