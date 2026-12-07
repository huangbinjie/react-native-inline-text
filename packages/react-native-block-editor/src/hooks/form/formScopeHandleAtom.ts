import { atom } from 'jotai';

/**
 * 容器作用域句柄 —— 表单容器（如 Tab）通过 FormScopeProvider 注入此句柄
 *
 * 字段通过 formScopeHandleAtom 隐式感应：
 * - 被 FormScopeProvider 包裹 → 读取到容器句柄 → scrollToField 先激活容器再滚动
 * - 未被包裹 → 值为 null → scrollToField 直接滚动到字段
 */
export interface ScopeHandle {
  /** 容器自激活（如切换到对应 Tab） */
  locateSelf: () => void;
}

/**
 * 独立的隔离 atom，不与 formInstanceAtom 耦合
 * 通过 jotai-scope ScopeProvider 在容器层注入
 */
export const formScopeHandleAtom = atom<ScopeHandle | null>(null);
