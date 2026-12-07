/**
 * @author zhengzhu
 * @date 2026-09-21
 * @description 邮箱 / 手机号 / 验证码的 Zod 校验模式与轻量布尔校验函数；从 formValidation.ts 拆出，行为不变。
 */
import { z } from 'zod';

import { CHINA_PHONE_REGEX } from "../../regex/validation";

// Zod 验证模式
export const emailSchema = z.string().email('请输入有效的邮箱地址');
export const phoneSchema = z
  .string()
  .regex(CHINA_PHONE_REGEX, '请输入有效的手机号码');
export function createCodeSchema(length: number = 4) {
  return z
    .string()
    .regex(new RegExp(`^\\d{${length}}$`), `请输入${length}位验证码`);
}

// 验证函数
export function validateEmail(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

export function validatePhone(value: string): boolean {
  return phoneSchema.safeParse(value).success;
}

export function validateCode(value: string, length: number = 4): boolean {
  return createCodeSchema(length).safeParse(value).success;
}
