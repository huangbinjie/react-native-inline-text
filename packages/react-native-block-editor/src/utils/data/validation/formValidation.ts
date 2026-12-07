/* eslint-disable @typescript-eslint/no-explicit-any */
import { isNumber, isPromise } from 'es-toolkit';

import { AnyFieldApi } from '@tanstack/react-form';

import { ERROR_MESSAGES } from "../../../constants/errorMessages";

import {
  type FieldValidateAsyncFn,
  type FieldValidateFn,
  type ValidationRules,
  createCustomValidator,
  createLengthValidator,
  createRequiredValidator,
  parseRuleValue,
} from './formValidationCore';
import { VALIDATION_TIMING } from './validationTiming';
import type { ValidationTiming } from './validationTiming';

// 拆至 validationTiming.ts（常量与重逻辑分离），此处 re-export 保持既有消费方零改动
export { VALIDATION_TIMING } from './validationTiming';
export type { ValidationTiming } from './validationTiming';

// 拆至 formValidationSchemas.ts（Zod 模式与轻量校验函数）与 formValidationCore.ts（公共类型 / 适配器 / 验证器工厂），
// 此处 re-export 保持既有消费方零改动
export {
  createCodeSchema,
  emailSchema,
  phoneSchema,
  validateCode,
  validateEmail,
  validatePhone,
} from './formValidationSchemas';
export { createDynamicValidationAdapter } from './formValidationCore';
export type {
  FieldValidateAsyncFn,
  FieldValidateFn,
  ValidateRule,
  ValidationRule,
  ValidationRules,
} from './formValidationCore';

// 导出 AnyFieldApi 类型供外部使用
export type { AnyFieldApi };

// =============================================================================
// 验证时机判断器
// =============================================================================

/**
 * 判断是否应该执行验证
 *
 * 核心逻辑：
 * - onChange 时：只有在配置的时机是 onChange，或者已经有错误时，才执行验证
 * - 其他时机：只有当配置的时机匹配当前钩子时，才执行验证
 *
 * @param effectiveTiming 有效的验证时机
 * @param currentHook 当前触发的钩子
 * @param field 字段对象
 * @returns 是否应该执行验证
 */
const shouldExecuteValidation = (
  effectiveTiming: ValidationTiming,
  currentHook: ValidationTiming,
  field: any,
): boolean => {
  // 获取字段是否有错误
  const { errors } = field.state?.meta ?? {};
  const hasError = errors && errors.length > 0;

  // 当前钩子是 onChange
  if (currentHook === VALIDATION_TIMING.ON_CHANGE) {
    // 只有当配置的时机是 onChange，或者已经有错误时，才执行验证
    return effectiveTiming === VALIDATION_TIMING.ON_CHANGE || hasError;
  }

  // 其他钩子：只有当配置的时机匹配当前钩子时，才执行验证
  return effectiveTiming === currentHook;
};

/**
 * 创建带条件判断的验证函数
 *
 * 核心逻辑：
 * - 在验证器内部判断是否应该执行验证
 * - 根据有效时机和当前钩子决定是否执行
 *
 * @param validatorFn 原始验证函数
 * @param ruleTiming 规则级验证时机
 * @param fieldLevelTiming 字段级验证时机
 * @param formLevelTiming 表单级验证时机
 * @param currentHook 当前触发的钩子
 * @returns 包装后的验证函数
 */
const createValidatorWithTiming = (
  validatorFn: FieldValidateFn | FieldValidateAsyncFn,
  ruleTiming: ValidationTiming | undefined,
  fieldLevelTiming: ValidationTiming | undefined,
  formLevelTiming: ValidationTiming | undefined,
  currentHook: ValidationTiming,
): FieldValidateFn | FieldValidateAsyncFn => {
  // 获取有效验证时机（规则级 > 字段级 > 表单级 > 默认 onSubmit）
  const effectiveTiming =
    ruleTiming ||
    fieldLevelTiming ||
    formLevelTiming ||
    VALIDATION_TIMING.ON_SUBMIT;

  // 返回包装后的验证函数
  return ((field: any) => {
    // 判断是否应该执行验证
    if (!shouldExecuteValidation(effectiveTiming, currentHook, field)) {
      return undefined;
    }

    // 执行原始验证
    return validatorFn(field);
  }) as FieldValidateFn | FieldValidateAsyncFn;
};

// =============================================================================
// 验证规则处理器映射
// =============================================================================

/** 翻译函数（兼容 react-i18next t）：支持 {{value}} 等插值选项 */
type TranslateFn = (key: string, options?: Record<string, unknown>) => string;

const VALIDATION_HANDLERS = {
  required: {
    getDefaultMessage: (t: TranslateFn, _inputType?: 'string' | 'number') =>
      t(ERROR_MESSAGES.FORM_REQUIRED),
    createValidator: createRequiredValidator,
  },
  min: {
    getDefaultMessage: (
      t: TranslateFn,
      inputType: 'string' | 'number',
      value?: number,
    ) =>
      t(
        inputType === 'number'
          ? ERROR_MESSAGES.FORM_MIN_VALUE
          : ERROR_MESSAGES.FORM_MIN_LENGTH,
        { value },
      ),
    createValidator: (
      value: number,
      message: string,
      inputType: 'string' | 'number',
    ) => createLengthValidator('min', value, message, inputType),
  },
  max: {
    getDefaultMessage: (
      t: TranslateFn,
      inputType: 'string' | 'number',
      value?: number,
    ) =>
      t(
        inputType === 'number'
          ? ERROR_MESSAGES.FORM_MAX_VALUE
          : ERROR_MESSAGES.FORM_MAX_LENGTH,
        { value },
      ),
    createValidator: (
      value: number,
      message: string,
      inputType: 'string' | 'number',
    ) => createLengthValidator('max', value, message, inputType),
  },
  validate: {
    getDefaultMessage: (t: TranslateFn, _inputType?: 'string' | 'number') =>
      t(ERROR_MESSAGES.FORM_FORMAT),
    createValidator: createCustomValidator,
  },
};

// =============================================================================
// 主要验证函数
// =============================================================================

/**
 * 生成 TanStack Form 验证器对象
 * 将 ValidationRules 转换为按验证时机分组的验证器数组
 * 支持同步和异步验证，遇到第一个错误即停止验证
 * 默认添加到 onChange 组，根据验证时机动态执行
 */
export function createTanStackFormValidators<T = any>(
  t: TranslateFn,
  rules?: ValidationRules<T>,
  inputType: 'string' | 'number' = 'string',
  fieldLevelTiming?: ValidationTiming,
  formLevelTiming?: ValidationTiming,
) {
  if (!rules) return {};

  // 验证器分组
  const validatorsByTiming: Record<string, FieldValidateFn[]> = {};
  const asyncValidatorsByTiming: Record<string, FieldValidateAsyncFn[]> = {};

  // 验证器添加函数（简化版：统一注册 + 执行时判断）
  const addValidator = (
    validatorFn: FieldValidateFn | FieldValidateAsyncFn,
    ruleTiming: ValidationTiming | undefined,
    debounceMs?: number,
  ) => {
    // 检测同步/异步
    const testField = {
      value: undefined,
      fieldApi: { state: { meta: { isTouched: false } } } as AnyFieldApi,
    };

    let isAsync = false;
    try {
      isAsync = isPromise(validatorFn(testField));
    } catch {
      // 检测失败，默认为同步
    }

    // 为每个时机创建并注册验证器
    const timings: ValidationTiming[] = [
      VALIDATION_TIMING.ON_CHANGE,
      VALIDATION_TIMING.ON_BLUR,
      VALIDATION_TIMING.ON_SUBMIT,
    ];

    for (const timing of timings) {
      // 创建带条件判断的验证器
      const wrappedValidator = createValidatorWithTiming(
        validatorFn,
        ruleTiming,
        fieldLevelTiming,
        formLevelTiming,
        timing,
      );

      // 根据同步/异步注册到对应的时机组
      if (isAsync) {
        const asyncTiming =
          timing === VALIDATION_TIMING.ON_CHANGE
            ? 'onChangeAsync'
            : timing === VALIDATION_TIMING.ON_SUBMIT
              ? 'onSubmitAsync'
              : 'onBlurAsync';

        if (!asyncValidatorsByTiming[asyncTiming]) {
          asyncValidatorsByTiming[asyncTiming] = [];
        }
        asyncValidatorsByTiming[asyncTiming].push(
          wrappedValidator as FieldValidateAsyncFn,
        );

        if (debounceMs) {
          (asyncValidatorsByTiming as any)[`${asyncTiming}DebounceMs`] =
            debounceMs;
        }
      } else {
        if (!validatorsByTiming[timing]) {
          validatorsByTiming[timing] = [];
        }
        validatorsByTiming[timing].push(wrappedValidator as FieldValidateFn);
      }
    }
  };

  // 统一的验证规则处理函数
  const processValidationRule = <U>(
    rule: U | undefined,
    handlerKey: keyof typeof VALIDATION_HANDLERS,
    fieldType: 'string' | 'number',
    translate: TranslateFn,
    debounceMs?: number,
  ) => {
    if (!rule) return;

    const handler = VALIDATION_HANDLERS[handlerKey];
    // 先解析规则值与用户自定义消息（占位默认消息），拿到 ruleValue 后
    // 再生成带 {{value}} 插值的默认消息（修复 max/min 错误提示显示字面 {{value}}）
    const {
      value: ruleValue,
      timing,
      message: userMessage,
    } = parseRuleValue(rule, '');

    // 规则值验证
    if (handlerKey === 'required' && !ruleValue) return;
    if (handlerKey !== 'required' && ruleValue === undefined) return;

    const message =
      userMessage ||
      handler.getDefaultMessage(
        translate,
        fieldType,
        isNumber(ruleValue) ? ruleValue : undefined,
      );

    const validator = handler.createValidator(ruleValue, message, fieldType);
    if (!validator) return;

    // 使用解析出的时机，parseRuleValue 已经处理了默认值
    // ValidateRule 默认为 onBlur，其他规则不设置默认值，让表单级默认值生效
    const ruleTiming = timing;

    // 添加到指定的时机组
    addValidator(validator, ruleTiming, debounceMs);
  };

  // 处理所有验证规则
  const { required, min, max, validate } = rules;

  processValidationRule(required, 'required', inputType, t);
  processValidationRule(min, 'min', inputType, t);
  processValidationRule(max, 'max', inputType, t);
  processValidationRule(
    validate,
    'validate',
    inputType,
    t,
    validate?.debounceMs,
  );

  // 构建最终的验证器对象
  const result: any = {};

  // 创建复合验证函数（短路验证）
  const createCompositeValidator = (validators: FieldValidateFn[]) => {
    return (field: any) => {
      for (const validator of validators) {
        const error = validator(field);

        if (error) {
          return error; // 遇到第一个错误即返回
        }
      }
      return undefined; // 所有验证通过
    };
  };

  const createCompositeAsyncValidator = (
    validators: FieldValidateAsyncFn[],
  ) => {
    return async (field: any) => {
      for (const validator of validators) {
        const error = await validator(field);
        if (error) {
          return error; // 遇到第一个错误即返回
        }
      }
      return undefined; // 所有验证通过
    };
  };

  // 添加同步验证器
  Object.entries(validatorsByTiming).forEach(([timing, validators]) => {
    if (validators.length > 0) {
      result[timing] = createCompositeValidator(validators);
    }
  });

  // 添加异步验证器
  Object.entries(asyncValidatorsByTiming).forEach(([timing, validators]) => {
    if (timing.endsWith('DebounceMs')) {
      // 防抖配置直接添加
      result[timing] = validators;
    } else if (validators.length > 0) {
      result[timing] = createCompositeAsyncValidator(validators);
    }
  });

  return result;
}
