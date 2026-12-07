/**
 * useFormUploadQueue — 表单级异步上传队列
 *
 * 统一「表单提交前等待所有待上传任务」的编排：
 * - 选择上传内容时只做预览 + register(runner)（不立即上传）
 * - 表单 submit 时调 runAll()：快照当前注册表 → 并行执行全部 runner（Promise.allSettled，
 *   单个失败不中断其它任务）→ 等待全部结束 → 汇总是否存在错误
 * - 成功 runner resolve 后自动注销；失败保留注册（status=error）供下次 submit 重试
 * - 显式注销（unregister）用于删图/换图/组件卸载，防泄漏
 * - isRunning 暴露「执行中」，表单项据此自动禁用，无需业务各自维护
 *
 * 与 useDeferredUpload / MediaUpload 的分工：
 * - 引擎负责「注册资产、进度跟踪、实际上传」（返回 ground truth 结果 Map）
 * - 队列只负责「任务注册/注销、统一等待、错误汇总」，不关心业务
 *
 * 铁律：仅非 CDN（isLocalUri，非 http）资源才注册队列/进引擎/触发上传动画——
 * CDN url（continue 回读、上传成功写回）一律静默跳过，绝不重复上传。
 *
 * 成败判定一律用 runner 内引擎返回值，不读引擎 React state（state 与 ref 存在同步滞后，
 * 直接读 state 会在 submit 刚结束时误判，导致失败被当成功、资源静默丢失）。
 */
import { useMemoizedFn } from 'ahooks';
import { useMemo, useRef, useState } from 'react';

type TaskStatus = 'registered' | 'running' | 'error';

interface QueueTask {
  runner: () => Promise<void>;
  status: TaskStatus;
}

export interface FormUploadQueue {
  /**
   * 注册执行器，返回注销函数。
   * 同 id 重复注册覆盖旧 runner（旧任务未执行则直接移除；已 running 的由 runAll 快照继续）。
   * runner 内完成「上传 + 表单数据更新」后 resolve；失败 reject 或抛错 → 队列记错并保留注册。
   */
  register: (id: string, runner: () => Promise<void>) => () => void;
  /**
   * submit 时调用：快照当前注册表 → 并行执行全部未完成任务 → 等待全部结束（含失败）。
   * 空队列直通（无任务直接继续 Submit）。进行中重复调用复用同一等待。
   */
  runAll: () => Promise<{ hasError: boolean }>;
  /** 是否有未完成任务（registered 或 error 状态；running 中不算，submit 已在进行） */
  hasPending: boolean;
  /** 是否正在执行任务（runAll 进行中）。表单项据此自动禁用，无需业务各自维护 */
  isRunning: boolean;
}

export function useFormUploadQueue(): FormUploadQueue {
  const tasksRef = useRef<Map<string, QueueTask>>(new Map());
  // 进行中的 runAll 等待（幂等复用）
  const runningRef = useRef<Promise<{ hasError: boolean }> | null>(null);
  // 版本号驱动 hasPending / isRunning 响应式更新（tasksRef 是 ref，不触发渲染）
  const [version, setVersion] = useState(0);
  const [isRunning, setIsRunning] = useState(false);

  const bump = useMemoizedFn(() => setVersion(v => v + 1));

  const unregister = useMemoizedFn((id: string) => {
    const task = tasksRef.current.get(id);
    if (!task) return;
    // running 中：从注册表移除（后续 runAll 不再包含），已启动的 promise 仍由
    // 进行中的 runAll 等待 —— 注销只表示「不再跟踪」，不中断执行
    tasksRef.current.delete(id);
    bump();
  });

  const register = useMemoizedFn((id: string, runner: () => Promise<void>) => {
    // 同 id 覆盖：先移除旧任务（未执行的丢弃；已 running 的由 runAll 快照继续）
    tasksRef.current.delete(id);
    tasksRef.current.set(id, { runner, status: 'registered' });
    bump();
    return () => unregister(id);
  });

  const runAll = useMemoizedFn(() => {
    if (runningRef.current) return runningRef.current;

    const snapshot = Array.from(tasksRef.current.entries())
      .filter(([, task]) => task.status !== 'running')
      .map(([id, task]) => {
        task.status = 'running';
        return { id, runner: task.runner };
      });

    setIsRunning(true);
    const wait = Promise.allSettled(snapshot.map(s => s.runner()))
      .then(results => {
        snapshot.forEach((s, i) => {
          if (results[i].status === 'fulfilled') {
            // 成功 + 业务数据处理完毕 → 自动注销
            tasksRef.current.delete(s.id);
          } else {
            const task = tasksRef.current.get(s.id);
            if (task) {
              // 失败保留注册（error 态），下次 runAll 经 runner 内部重试
              task.status = 'error';
            }
          }
        });
        bump();
        return {
          hasError: results.some(r => r.status === 'rejected'),
        };
      })
      .finally(() => {
        runningRef.current = null;
        setIsRunning(false);
      });
    runningRef.current = wait;
    return wait;
  });

  const hasPending = useMemo(() => {
    for (const task of tasksRef.current.values()) {
      if (task.status === 'registered' || task.status === 'error') {
        return true;
      }
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version 驱动重算
  }, [version]);

  // 返回引用稳定（仅 hasPending/isRunning 语义变化时更新）：queue 是 Context value，
  // 消费者（MediaUpload 自注册 effect）以它为 dep——每次渲染新建对象会形成
  // register → bump → re-render → 新引用 → effect 重跑 的无限循环（测试环境 OOM，
  // 生产中被 submit 打破但持续空转，且 runAll 快照瞬间任务可能恰被循环 unregister）
  // deps 列全（register/runAll 为 useMemoizedFn 稳定引用，不触发重算）——
  // 引用实际仅在 hasPending/isRunning 语义变化时更新
  return useMemo(
    () => ({ register, runAll, hasPending, isRunning }),
    [register, runAll, hasPending, isRunning],
  );
}

// 队列统一经 form context 暴露（FormInstanceState.uploadQueue），不再有独立 Provider：
// - 字段子组件（MediaUpload 等）：useOptionalFormUploadQueue（useFormInstance.tsx）可选消费自注册
// - 组件体外 / 命令式场景：formRef.current.uploadQueue（FormRef 即 FormInstanceState）
