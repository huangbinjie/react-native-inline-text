import { useLatest } from 'ahooks';
import { useAtomValue } from 'jotai';
import { useEffect } from 'react';

import { formScopeHandleAtom } from "../../../../../hooks/form/formScopeHandleAtom";
import { useFormInstance } from "../../../../../hooks/form/useFormInstance";
import type { FieldRef } from "../../../../../hooks/form/useFormInstance";

export interface UseFieldRefOptions<TValue> {
  /** 字段名（对应 initialValues 的 key） */
  name: string;
  /** 输入预处理（每次按键）：去非数字、去前缀等 */
  inputBefore?: (text: string, prevValue: string) => string;
  /** 提交时转换：如手机号 E.164 */
  submitAfter?: (value: TValue) => unknown;
  /** 快照归一化（mount 时）：确保 dirty 比较类型一致，如 string→number */
  snapshotNormalize?: (value: unknown) => unknown;
  /** 定位到当前字段（滚动到可视区域） */
  locateSelf?: () => void;
}

/**
 * 创建并注册字段引用对象
 *
 * 稳定 ref 模式（基于 ahooks useLatest）：
 * - useLatest 同步保持最新 props 引用，无 stale window
 * - mount 时注册一次 FieldRef 到 Form，unmount 时自动清理
 * - Form 始终通过 getter 访问最新的转换函数，无需重新注册
 *
 * 隐式感应容器：
 * - 通过 formScopeHandleAtom 读取容器上下文
 * - 被 FormScopeProvider 包裹 → scopeHandle 非空 → scrollToField 先激活容器
 * - 未被包裹 → scopeHandle 为 null → scrollToField 直接滚动
 */
export function useFieldRef<TValue = unknown>(
  options: UseFieldRefOptions<TValue>,
): void {
  const { name } = options;
  const formInstance = useFormInstance();
  const scopeHandle = useAtomValue(formScopeHandleAtom);

  // useLatest 同步保持最新引用（比 useRef + useEffect(no deps) 更安全，无 stale window）
  const inputBeforeRef = useLatest(options.inputBefore);
  const submitAfterRef = useLatest(options.submitAfter);
  const snapshotNormalizeRef = useLatest(options.snapshotNormalize);
  const locateSelfRef = useLatest(options.locateSelf);
  const scopeHandleRef = useLatest(scopeHandle);

  // mount 时注册一次 FieldRef，unmount 时自动清理
  // scopeHandle 用 useLatest 读取，不加入依赖数组，避免内联 locateSelf 导致反复重注册
  useEffect(() => {
    const fieldRef: FieldRef = {
      name,
      get inputBefore() {
        return inputBeforeRef.current;
      },
      get submitAfter() {
        return submitAfterRef.current as
          | ((value: unknown) => unknown)
          | undefined;
      },
      get snapshotNormalize() {
        return snapshotNormalizeRef.current;
      },
      get locateSelf() {
        return locateSelfRef.current;
      },
    };
    formInstance.registerFieldRef(name, fieldRef, scopeHandleRef.current);

    return () => {
      formInstance.unregisterFieldRef(name);
    };
  }, [
    name,
    formInstance,
    inputBeforeRef,
    submitAfterRef,
    snapshotNormalizeRef,
    locateSelfRef,
    scopeHandleRef,
  ]);
}
