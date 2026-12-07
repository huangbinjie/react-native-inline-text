import { useUnmount } from 'ahooks';
import { type Atom, type WritableAtom, atom, useAtomValue } from 'jotai';
import { createStore } from 'jotai/vanilla';
import { useCallback, useEffect, useRef } from 'react';

/** 全局 Jotai store，供 JotaiProvider 和命令式 reset 函数共用 */
export const jotaiStore = createStore();

/** 命令式读取 atom 当前值，不触发订阅和重渲染 */
export function getAtomValue<T>(a: Atom<T>): T {
  return jotaiStore.get(a);
}

/** 命令式设置 atom 值，不触发当前组件重渲染（其他订阅者仍会更新） */
export function setAtomValue<T>(a: WritableAtom<T, [T], void>, value: T): void {
  jotaiStore.set(a, value);
}

// ═══════════════════════════════════════════════════════════════════════════
// Loading — 带级别的全局 loading 状态
// ═══════════════════════════════════════════════════════════════════════════
//
// 数值越小级别越高，单事件不考虑并发：
//   GLOBAL = 0  (最高)
//   SCREEN = 1
//   DRAWER = 2  (最低)
//
// 传播规则：loading 在级别 N 时，级别 >= N 的监听者看到 loading。
// 抽屉级 loading 不影响屏幕级监听。
//
// 使用 jotaiStore.set() 直接更新，绕过 Form 的 ScopeProvider 隔离。

/** Loading 级别 — 数值越小优先级越高 */
export const LOADING_LEVEL = {
  /** 全局 — 所有级别都看到 loading */
  GLOBAL: 0,
  /** 屏幕级 — 屏幕和抽屉看到 loading */
  SCREEN: 1,
  /** 抽屉级 — 仅抽屉看到 loading */
  DRAWER: 2,
} as const satisfies Record<string, number>;

export type LoadingLevel = (typeof LOADING_LEVEL)[keyof typeof LOADING_LEVEL];

/** 当前活跃的 loading 级别，null 表示无 loading */
export const loadingLevelAtom = atom<number | null>(null);

/** 检查指定级别是否正在加载（活跃级别 <= 该级别时为 true） */
export function useIsLoading(level: LoadingLevel): boolean {
  const activeLevel = useAtomValue(loadingLevelAtom);
  return activeLevel !== null && activeLevel <= level;
}

/**
 * 获取指定级别的 start / end 方法。
 *
 * 用 jotaiStore.set() 直接更新，绕过 Form 的 jotai-scope ScopeProvider 隔离。
 * 卸载时自动清除残留 loading。
 */
export function useLoading(level: LoadingLevel) {
  const levelRef = useRef(level);

  // 在 effect 中同步 ref（非渲染期间），避免 react-hooks/refs 规则报错
  useEffect(() => {
    levelRef.current = level;
  });

  const start = useCallback(() => {
    jotaiStore.set(loadingLevelAtom, levelRef.current);
  }, []);

  const end = useCallback(() => {
    jotaiStore.set(loadingLevelAtom, prev =>
      prev === levelRef.current ? null : prev,
    );
  }, []);

  // 卸载清理：如果 loading 仍在自己级别，清除
  useUnmount(() => {
    jotaiStore.set(loadingLevelAtom, prev =>
      prev === levelRef.current ? null : prev,
    );
  });

  return { start, end };
}

// ═══════════════════════════════════════════════════════════════════════════
// DoneKeyboardAccessory — 全局 Done 键盘附件（label 或 null）
// ═══════════════════════════════════════════════════════════════════════════

/**
 * null = 隐藏，string = 可见且显示此文本。
 * 用 jotaiStore.set() 直接更新，绕过 Form 的 jotai-scope ScopeProvider 隔离。
 */
export const doneKeyboardAccessoryAtom = atom<string | null>(null);

// RAF 合并状态：同一帧内 show 优先于 hide，解决 focus→blur 乱序
let pendingShow = false;
let pendingLabel = '';
let rafId: number | null = null;

function flushDoneAccessory() {
  rafId = null;
  jotaiStore.set(doneKeyboardAccessoryAtom, pendingShow ? pendingLabel : null);
  pendingShow = false;
  pendingLabel = '';
}

/**
 * 控制全局 Done 键盘附件。
 * 使用 RAF 合并同一帧内的 show/hide：show 始终优先。
 */
export function useDoneKeyboardAccessory() {
  const show = useCallback((label: string) => {
    pendingShow = true;
    pendingLabel = label;
    if (rafId === null) {
      rafId = requestAnimationFrame(flushDoneAccessory);
    }
  }, []);

  const hide = useCallback(() => {
    if (rafId === null) {
      rafId = requestAnimationFrame(flushDoneAccessory);
    }
  }, []);

  return { show, hide };
}
