/**
 * editor/hooks/useEditorHistory — Editor 模块的 undo / redo 历史栈。
 *
 * ## 设计目标
 * 历史栈独立于 React 文档渲染。单块编辑使用 commitBlock，仅记录所在块；
 * 增删、重排和其他结构性事务使用 commit，记录完整的可序列化文档快照。
 *
 * ## 粒度策略
 * coalesce: 'text' 在 500ms 窗口内合并同一块的连续输入，并保留该轮输入前的快照。
 * Undo / Redo 读写历史后通知订阅者，保存准备产生的素材 URL 回写走 skipHistory。
 *
 * ## native textStorage 同步
 * Editor 的状态分成「RState (blocks)」和「native textStorage」两份。
 * undo/redo 时 caller 必须额外用 imperative 调用
 * `activeEnrichedInputRef.current?.setValue(html)` + `setSelection(...)`
 * 把回滚后的内容推回 native —— **否则视觉不回滚**。
 * 本 hook 不持有 native ref（只存可序列化的数据快照），同步动作由 caller 负责。
 */
import { isEqual } from 'es-toolkit';
import { isArray, isObject } from 'es-toolkit/compat';
import { useState, useSyncExternalStore } from 'react';

import type { EditorBlock } from '../edit/types';

/** Push 行为：决定是否与栈顶合并（用于文字输入的 coalesce）。 */
export type HistoryCoalesce = 'none' | 'text';

/**
 * 比较两份 blocks 是否内容等价 —— 用于在 commit 入口拦掉「同一份状态被
 * 重复推送」的程序性回流（focus / setValue 触发的等价 onChangeHtml）。
 *
 * 忽略 dirty 元数据后做深比较，覆盖 text、media、embed、table 和 widget 的
 * 所有可序列化内容。这样新增 block 字段不会静默绕过 undo。
 *
 * dirty 只表示需要持久化，不属于用户内容，因此不参与比较。
 */
const isBlocksContentEqual = (a: EditorBlock[], b: EditorBlock[]): boolean => {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === y) {
      continue;
    }
    if (x.widgetKey !== y.widgetKey || x.id !== y.id) {
      return false;
    }
    const { dirty: _xDirty, ...xContent } = x;
    const { dirty: _yDirty, ...yContent } = y;
    if (!isEqual(xContent, yContent)) {
      return false;
    }
  }
  return true;
};

export interface EditorHistoryApi {
  /** 历史栈是否可 undo（past 非空）。 */
  canUndo: boolean;
  /** 历史栈是否可 redo（future 非空）。 */
  canRedo: boolean;
  canUndoNow: () => boolean;
  canRedoNow: () => boolean;
  /**
   * 提交一次变更。
   *
   * @param prevBlocks 变更前的 blocks 快照（将入 past 栈）
   * @param nextBlocks 变更后的 blocks（不存栈，由 caller 自行 setBlocks）
   * @param options.coalesce `'text'` 时尝试与栈顶合并（500ms 窗口内同类型）。
   */
  commit: (
    prevBlocks: EditorBlock[],
    nextBlocks: EditorBlock[],
    options?: { coalesce?: HistoryCoalesce },
  ) => void;
  /** 清空历史栈（重置 / 切换 document 时调用）。 */
  reset: (initialBlocks: EditorBlock[]) => void;
  /** 撤销，返回应回滚到的 blocks（或 null 表示无可 undo）。 */
  undo: (currentBlocks: EditorBlock[]) => EditorBlock[] | null;
  /** 重做，返回应前进到的 blocks（或 null 表示无可 redo）。 */
  redo: (currentBlocks: EditorBlock[]) => EditorBlock[] | null;
  /**
   * 订阅 history 栈变化（past/future 在 commit/undo/redo/reset 后触发）。
   * 返回取消订阅函数。用于 Screen 层 headerRight 的按钮 disable 态更新。
   */
  subscribe: (listener: () => void) => () => void;
}

/** Coalesce 窗口：连续文字输入在此时长（毫秒）内合并为一个历史条目。 */
const COALESCE_TEXT_MS = 500;
/** 历史栈深度上限，防止长时间编辑吃光内存。 */
const MAX_HISTORY_SIZE = 100;

type HistorySnapshot = { blocks: EditorBlock[] } | { block: EditorBlock };

interface StackEntry {
  snapshot: HistorySnapshot;
  /** 入栈时的 commit 模式，用于判断是否可与后续 text commit 合并。 */
  coalesce: HistoryCoalesce;
  /** 入栈时间戳，配合 COALESCE_TEXT_MS 判断是否仍在合并窗口内。 */
  timestamp: number;
}

function cloneSerializable<T>(value: T): T {
  if (isArray(value)) {
    return value.map(item => cloneSerializable(item)) as T;
  }

  if (isObject(value)) {
    const clone: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(
      ([key, nestedValue]) => {
        clone[key] = cloneSerializable(nestedValue);
      },
    );
    return clone as T;
  }

  return value;
}

const cloneBlocks = (blocks: EditorBlock[]): EditorBlock[] =>
  cloneSerializable(blocks);

/** Store history independently from the root editor's rendering. */
export function createEditorHistory() {
  let past: StackEntry[] = [];
  let future: StackEntry[] = [];
  let lastTextCommitAt = 0;
  let revision = 0;
  const listeners = new Set<() => void>();
  const publish = () => {
    revision++;
    listeners.forEach(listener => listener());
  };
  const canUndoNow = () => past.length > 0;
  const canRedoNow = () => future.length > 0;
  const last = () => past.at(-1);

  const push = (snapshot: HistorySnapshot, coalesce: HistoryCoalesce) => {
    const timestamp = Date.now();
    const previous = last();
    // Keep the first snapshot in a typing burst and refresh its time window.
    if (
      coalesce === 'text' &&
      previous?.coalesce === 'text' &&
      timestamp - lastTextCommitAt < COALESCE_TEXT_MS &&
      ('blocks' in snapshot
        ? 'blocks' in previous.snapshot
        : 'block' in previous.snapshot &&
          previous.snapshot.block.id === snapshot.block.id)
    ) {
      previous.timestamp = timestamp;
    } else {
      past.push({ snapshot: cloneSerializable(snapshot), coalesce, timestamp });
      if (past.length > MAX_HISTORY_SIZE) past.shift();
      if (coalesce === 'text') lastTextCommitAt = timestamp;
    }
    future = [];
    publish();
  };

  const move = (
    from: StackEntry[],
    to: StackEntry[],
    current: EditorBlock[],
  ): EditorBlock[] | null => {
    const entry = from.pop();
    if (!entry) return null;
    const { snapshot } = entry;
    if ('block' in snapshot) {
      const index = current.findIndex(block => block.id === snapshot.block.id);
      if (index === -1) {
        from.push(entry);
        return null;
      }
      to.push({
        snapshot: { block: cloneSerializable(current[index]) },
        coalesce: 'none',
        timestamp: Date.now(),
      });
      const restored = current.slice();
      restored[index] = cloneSerializable(snapshot.block);
      publish();
      return restored;
    }
    to.push({
      snapshot: { blocks: cloneBlocks(current) },
      coalesce: 'none',
      timestamp: Date.now(),
    });
    publish();
    return cloneBlocks(snapshot.blocks);
  };

  return {
    get canUndo() {
      return canUndoNow();
    },
    get canRedo() {
      return canRedoNow();
    },
    canUndoNow,
    canRedoNow,
    getRevision: () => revision,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(
      prev: EditorBlock[],
      next: EditorBlock[],
      options?: { coalesce?: HistoryCoalesce },
    ) {
      if (isBlocksContentEqual(prev, next)) return;
      push({ blocks: prev }, options?.coalesce ?? 'none');
    },
    commitBlock(
      prev: EditorBlock,
      next: EditorBlock,
      coalesce: HistoryCoalesce = 'none',
    ) {
      if (isBlocksContentEqual([prev], [next])) return;
      push({ block: prev }, coalesce);
    },
    reset(_nextInitialBlocks: EditorBlock[]) {
      past = [];
      future = [];
      lastTextCommitAt = 0;
      publish();
    },
    undo: (current: EditorBlock[]) => move(past, future, current),
    redo: (current: EditorBlock[]) => move(future, past, current),
  } satisfies EditorHistoryApi & {
    getRevision: () => number;
    commitBlock(
      prev: EditorBlock,
      next: EditorBlock,
      coalesce?: HistoryCoalesce,
    ): void;
  };
}

export function useEditorHistory(
  _initialBlocks: EditorBlock[],
): EditorHistoryApi {
  const [history] = useState(createEditorHistory);
  useSyncExternalStore(history.subscribe, history.getRevision);
  return history;
}
