import { createContext, useContext } from 'react';

/**
 * 表单字段可见性上下文
 *
 * 由 FormScopeProvider 注入，FormFieldContainer 消费。
 * 非活跃 Tab 中 visible=false，FormFieldContainer 跳过 children 渲染（仅保留 FieldRef 注册 + 高度占位）。
 * 无 Provider 时默认 true（正常渲染）。
 */
export const FormFieldVisibleContext = createContext(true);

/** 读取当前表单字段的可见性状态 */
export function useFormFieldVisible(): boolean {
  return useContext(FormFieldVisibleContext);
}
