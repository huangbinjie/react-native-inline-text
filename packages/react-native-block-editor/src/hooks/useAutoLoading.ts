/* eslint-disable @typescript-eslint/no-explicit-any */
import { useBoolean } from 'ahooks';
import { useMemoizedFn, useUnmount } from 'ahooks';
import { isPromise } from 'es-toolkit';
import { useRef } from 'react';

/**
 * 自动管理 Loading 状态的 Hook
 * @param fun 执行函数
 * @param delay 延迟结束时间。
 * - delay >= 0: 自动处理结束，执行完后等待 delay 毫秒关闭。
 * - delay < 0: 手动处理结束（锁定模式），成功后不关闭 Loading，防止用户继续操作。
 */
export const useAutoLoading = <T extends (...args: any[]) => any>(
  fun?: T,
  delay = 0,
) => {
  const [loading, { setTrue: show, setFalse: hide }] = useBoolean(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAndHide = useMemoizedFn(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    hide();
  });

  useUnmount(clearAndHide);

  // 使用泛型 T 约束输入输出，确保类型完全一致
  const run = useMemoizedFn(
    async (...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
      // 1. 重置之前的定时器
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      // 2. 如果没有传入函数，直接返回空（或根据业务抛错）
      if (!fun) return undefined as any;

      const result = fun(...args);

      // 3. 非异步函数处理
      if (!isPromise(result)) {
        return result;
      }

      // 4. 异步函数处理 - 使用 finally 兜底
      show(); // 设置 loading = true
      try {
        const response = await result;
        return response;
      } finally {
        // 根据 delay 参数决定是否自动关闭
        if (delay >= 0) {
          // 自动关闭模式（包括默认 delay = 0）
          if (timerRef.current) {
            clearTimeout(timerRef.current);
          }
          timerRef.current = setTimeout(hide, delay);
        }
        // delay < 0 时不自动关闭，保持原有行为（锁定模式）
      }
    },
  ) as T; // 强转为 T，使外部调用 run 时拥有与 fun 完全一致的类型签名

  return { loading, run, hide: clearAndHide };
};
