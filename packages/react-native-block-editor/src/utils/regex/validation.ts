/**
 * 表单验证相关正则表达式
 */

/**
 * 中国大陆手机号验证
 * @description 验证 11 位中国大陆手机号，以 1 开头，第二位为 3-9
 * @pattern /^1[3-9]\d{9}$/
 * @example CHINA_PHONE_REGEX.test('13812345678') // true
 */
export const CHINA_PHONE_REGEX = /^1[3-9]\d{9}$/;
