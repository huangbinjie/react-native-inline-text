/**
 * @author zhengzhu
 * @date 2026-09-21
 * @description 表单验证底层构件：公共类型 + 动态同步/异步适配器 + 规则值解析 + required/min/max/自定义验证器工厂（仅供 formValidation.ts 内部使用，主文件不对外 re-export 这些内部构件）；从 formValidation.ts 拆出，行为不变。
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { isFunction, isPromise, isString } from 'es-toolkit';
import { z } from 'zod';

import { AnyFieldApi } from '@tanstack/react-form';

import { logError, logWarn } from '../../system/logger';
import type { ValidationTiming } from './validationTiming';

const LOG_TAG = 'FormValidation';

export type FieldValidateFn = (field: {
  value: any;
  fieldApi: AnyFieldApi;
}) => string | undefined;

export type FieldValidateAsyncFn = (field: {
  value: any;
  fieldApi: AnyFieldApi;
}) => Promise<string | undefined>;

// 统一的验证规则类型
export interface ValidationRule<T = any> {
  value: T;
  message?: string;
  /** 验证时机，默认为 'onChange' */
  timing?: ValidationTiming;
  /** 异步验证防抖时间（毫秒），仅对异步验证有效 */
  debounceMs?: number;
}

export interface ValidateRule<T = any> {
  value: (val: {
    value: T;
    fieldApi: AnyFieldApi;
  }) => boolean | string | Promise<boolean | string>;
  message?: string;
  /** 验证时机，默认为 'onBlur' */
  timing?: ValidationTiming;
  /** 异步验证防抖时间（毫秒），仅对异步验证有效 */
  debounceMs?: number;
}

export interface ValidationRules<T = any> {
  required?: boolean | ValidationRule<boolean>;
  min?: number | ValidationRule<number>;
  max?: number | ValidationRule<number>;
  validate?: ValidateRule<T>;
}

/**
 * 创建动态验证适配器
 * 在运行时检测验证函数是否为异步，并自动适配到正确的验证时机
 *
 * @param validationFn 验证函数
 * @param timing 首选验证时机
 * @param customMessage 自定义错误消息
 * @returns 适配后的验证函数
 */
export function createDynamicValidationAdapter(
  validationFn: FieldValidateFn,
  customMessage?: string,
): FieldValidateFn | FieldValidateAsyncFn {
  // 如果有自定义消息，包装验证函数
  if (customMessage) {
    const originalFn = validationFn;
    validationFn = field => {
      const result = originalFn(field);

      // 如果原始结果已经是字符串，使用自定义消息
      if (isString(result)) {
        return customMessage;
      }

      // 如果原始结果是 false，使用自定义消息
      if (result === false) {
        return customMessage;
      }

      return result;
    };
  }

  // 检查是否为异步验证函数
  try {
    // 修复：添加 validationFn 参数有效性检查
    if (!validationFn || !isFunction(validationFn)) {
      throw new Error('Validation function is undefined or not a function');
    }

    const testField = {
      value: undefined,
      fieldApi: { state: { meta: { isTouched: false } } } as AnyFieldApi,
    };

    const testResult = validationFn(testField);

    if (isPromise(testResult)) {
      // 是异步验证函数，返回异步包装器
      return async (field: { value: any; fieldApi: AnyFieldApi }) => {
        try {
          const result = await validationFn(field);
          return result;
        } catch (error) {
          logWarn(LOG_TAG, 'Async validation error:', error);
          return '验证失败，请重试';
        }
      };
    } else {
      // 是同步验证函数，直接返回
      return (field: { value: any; fieldApi: AnyFieldApi }) => {
        try {
          return validationFn(field);
        } catch (error) {
          logWarn(LOG_TAG, 'Sync validation error:', error);
          return undefined;
        }
      };
    }
  } catch (error) {
    // 检测过程出错，默认为同步验证
    logWarn(
      LOG_TAG,
      'Validation function detection failed, defaulting to sync:',
      error,
    );
    return (field: { value: any; fieldApi: AnyFieldApi }) => {
      try {
        return validationFn(field);
      } catch (syncError) {
        logWarn(LOG_TAG, 'Sync validation error:', syncError);
        return undefined;
      }
    };
  }
}

// 工具函数：解析规则值和消息
export function parseRuleValue<T>(
  rule: T | ValidationRule<T> | ValidateRule<T> | undefined,
  defaultMessage: string,
): { value: T; message: string; timing?: ValidationTiming } {
  // 修复：先处理 undefined 和 null 的情况，避免 'value' in rule 操作导致错误
  if (rule === null || rule === undefined) {
    return {
      value: rule as T,
      message: defaultMessage,
      timing: undefined,
    };
  }

  // 此处保留 typeof（不用 isPlainObject）：es-toolkit 谓词类型签名 `value is Record<PropertyKey, any>`
  // 对泛型 T 的窄化不足（`(T & {}) & Record` 仍可能被 TS 判为原始值，`'value' in rule` 报 TS2638）；
  // typeof 内建守卫可正确窄化为非原始类型。
  const isRuleObject = typeof rule === 'object' && 'value' in rule;
  if (isRuleObject) {
    // 检查是否为 ValidateRule 类型（value 是函数）
    if (isFunction(rule.value)) {
      // 这是 ValidateRule 类型，保持原样返回
      return {
        value: rule as T,
        message: (rule as any).message || defaultMessage,
        timing: (rule as any).timing, // 移除默认值，依赖表单级的 onSubmit 兜底
      };
    } else {
      // 这是 ValidationRule 类型，提取 value
      return {
        value: rule.value,
        message: rule.message || defaultMessage,
        timing: rule.timing,
      };
    }
  }

  return {
    value: rule as T,
    message: defaultMessage,
    timing: undefined,
  };
}

// =============================================================================
// 验证器创建工厂
// =============================================================================

/**
 * 创建必填验证器
 */
export const createRequiredValidator = (
  isRequired: boolean,
  message: string,
): FieldValidateFn | FieldValidateAsyncFn | null => {
  if (!isRequired) return null;
  return createDynamicValidationAdapter(field => {
    const actualValue = field.value;
    if (
      actualValue === undefined ||
      actualValue === null ||
      actualValue === '' ||
      (isString(actualValue) && actualValue.trim() === '')
    ) {
      return message;
    }
    return undefined;
  });
};

/**
 * 创建长度验证器（min/max）
 */
export const createLengthValidator = (
  type: 'min' | 'max',
  value: number,
  message: string,
  inputType: 'string' | 'number',
): FieldValidateFn | FieldValidateAsyncFn => {
  const numberSchema =
    type === 'min'
      ? z.number().min(value, message)
      : z.number().max(value, message);
  const stringSchema =
    type === 'min'
      ? z.string().min(value, message)
      : z.string().max(value, message);
  const schema = inputType === 'number' ? numberSchema : stringSchema;

  return createDynamicValidationAdapter(field => {
    const fieldValue =
      inputType === 'number' ? Number(field.value) : field.value;
    const result = schema.safeParse(fieldValue);
    return result.success ? undefined : result.error.issues[0]?.message;
  });
};

/**
 * 创建自定义验证器
 */
export const createCustomValidator = (
  ruleValue: any,
  message: string,

  _inputType: 'string' | 'number',
): FieldValidateFn | FieldValidateAsyncFn => {
  // ruleValue 应该是 ValidateRule 对象
  const validateRule = ruleValue as ValidateRule<any>;

  // 修复：增强 validateRule 对象结构验证
  if (!validateRule || validateRule === null || validateRule === undefined) {
    logError(
      LOG_TAG,
      'validateRule is undefined, null, or invalid:',
      validateRule,
    );
    // 返回一个总是通过的验证器
    return createDynamicValidationAdapter(() => undefined);
  }

  // 修复：增强 validateRule.value 的函数类型检查
  if (!validateRule.value || !isFunction(validateRule.value)) {
    logError(LOG_TAG, 'validateRule.value is not a valid function:', {
      validateRule,
      valueType: typeof validateRule.value,
      value: validateRule.value,
      hasValueProperty: 'value' in validateRule,
    });
    // 返回一个总是通过的验证器
    return createDynamicValidationAdapter(() => undefined);
  }

  return createDynamicValidationAdapter(field => {
    try {
      const result = validateRule.value(field);
      if (isString(result)) return result;
      // false 表示格式错误，undefined 表示跳过校验（如空值非必填场景）
      if (result === false) return validateRule.message || message;
      return undefined;
    } catch (error) {
      logError(LOG_TAG, 'Custom validation error:', error);
      return validateRule.message || message;
    }
  }, validateRule.message || message);
};
