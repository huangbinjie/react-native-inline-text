/**
 * @author zhengzhu-1m
 * @date 2026-08-18
 * @description 表单验证时机常量。从 formValidation 拆出：后者顶层依赖 errorMessages →
 * @/i18n 初始化链，轻量消费方（如 sharedPricingRules）只取本常量可避免拉起重模块图、
 * 改变 jest 下的模块加载顺序。
 */

/**
 * 验证时机常量
 */
export const VALIDATION_TIMING = {
  ON_CHANGE: 'onChange',
  ON_BLUR: 'onBlur',
  ON_SUBMIT: 'onSubmit',
} as const;

/**
 * 验证时机类型
 */
export type ValidationTiming =
  (typeof VALIDATION_TIMING)[keyof typeof VALIDATION_TIMING];
