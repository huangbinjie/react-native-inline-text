/**
 * EditorCommandsContext — 编辑器命令上下文（精简版）。
 *
 * 只提供抽象的块级操作和状态，不包含任何 block 类型专属的 handler。
 * 仅使用命令的消费者走 useEditorActions，不订阅文档顺序或焦点状态。
 *
 * ## 职责边界
 * - 本 context：blocks[] CRUD、hasChanges、focusedBlockId、deleteSelectedBlock（块级抽象操作）
 * - EditorBlockRegistryContext：block handle 注册表、useFocusedRegion()
 * - 各 block：自身类型专属操作通过 props 传入（BlockRenderer → TextWidget）
 *
 * ## 设计原则
 * - focusedBlockId 替代 editingTextBlockId + selectedBlockId（统一为一个来源）
 * - focused block 的 `widgetKey === 'text'` → isEditingText（派生值，不需要独立 state）
 */
import { useMemoizedFn } from 'ahooks';
import React, { createContext, useContext, useMemo } from 'react';

import type { EditorBlock, EditorTextSelectionRange } from '../../edit/types';
import type { BlockInstance } from '../runtime/BlockInstance';
import type { ContentInsertionTarget } from '../runtime/controllers';
import { useOptionalRteHost } from './RteHostContext';

export interface EditorCommandsContextValue {
  blocks: EditorBlock<unknown>[];
  getBlocks?: () => EditorBlock[];
  getBlock?: (id: string) => EditorBlock | undefined;
  getRootBlockInstances?: () => readonly BlockInstance<EditorBlock>[];
  runtime?: import('../registry/types').WidgetRuntimeContext;
  updateBlocks: (
    updater: (current: EditorBlock<unknown>[]) => EditorBlock<unknown>[],
    options?: {
      coalesce?: 'none' | 'text';
      skipHistory?: boolean;
      historyPrevOverride?: EditorBlock[];
    },
  ) => void;
  updateBlock?: (
    instance: BlockInstance<EditorBlock>,
    updater: (block: EditorBlock) => EditorBlock,
    options?: Parameters<EditorCommandsContextValue['updateBlocks']>[1],
  ) => void;
  setHasChangesTrue: () => void;
  isBlockDeletable?: (block: EditorBlock<unknown>) => boolean;

  /** 当前聚焦的 block id（单一来源，替代 editingTextBlockId + selectedBlockId） */
  focusedBlockId: string | null;
  setFocusedBlockId: (id: string | null) => void;

  /** 删除当前选中的块，自动 focus 到相邻块 */
  deleteSelectedBlock: () => void;

  /** Move a document block without recreating its widget or native inputs. */
  moveBlock: (blockId: string, delta: number) => void;

  /** Present only for content containers; restricted input regions omit it. */
  captureInsertionTarget?: (
    blockId: string,
    selection: EditorTextSelectionRange | null,
  ) => ContentInsertionTarget | null;

  /**
   * 聚焦非文本块的光标（image / video / embed）。
   * TextWidget 在 Backspace 合并时，若上一块是非文本块，需要导航到该块的光标。
   * 由主文件实现，内部调用 handleFocusNonTextCursor。
   */
  /** Return true when this scope retains the source input for atomic selection. */
  focusNonTextBlock: (
    blockId: string,
    side: 'left' | 'right',
    sourceTextBlockId?: string,
  ) => boolean | void;
}

const EditorCommandsContext = createContext<EditorCommandsContextValue | null>(
  null,
);
type EditorActionsContextValue = Omit<
  EditorCommandsContextValue,
  'blocks' | 'focusedBlockId' | 'getBlocks'
> & {
  getBlocks(): EditorBlock[];
  getBlock(id: string): EditorBlock | undefined;
  updateBlock: NonNullable<EditorCommandsContextValue['updateBlock']>;
};
const EditorActionsContext = createContext<EditorActionsContextValue | null>(
  null,
);
const EditorBlocksContext = createContext<EditorBlock[] | null>(null);

export function EditorCommandsProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: EditorCommandsContextValue;
}) {
  const getBlocks = useMemoizedFn(() => value.getBlocks?.() ?? value.blocks);
  const getBlock = useMemoizedFn((id: string) =>
    value.getBlock
      ? value.getBlock(id)
      : getBlocks().find(block => block.id === id),
  );
  const updateBlocks = useMemoizedFn(
    (...args: Parameters<EditorCommandsContextValue['updateBlocks']>) =>
      value.updateBlocks(...args),
  );
  const updateBlock = useMemoizedFn<
    NonNullable<EditorCommandsContextValue['updateBlock']>
  >((instance, updater, options) => {
    if (value.updateBlock) value.updateBlock(instance, updater, options);
    else
      value.updateBlocks(
        blocks =>
          blocks.map(block =>
            block === instance.getSnapshot() ? updater(block) : block,
          ),
        options,
      );
  });
  const setHasChangesTrue = useMemoizedFn(() => value.setHasChangesTrue());
  const setFocusedBlockId = useMemoizedFn((id: string | null) =>
    value.setFocusedBlockId(id),
  );
  const deleteSelectedBlock = useMemoizedFn(() => value.deleteSelectedBlock());
  const moveBlock = useMemoizedFn((blockId: string, delta: number) =>
    value.moveBlock(blockId, delta),
  );
  const focusNonTextBlock = useMemoizedFn(
    (...args: Parameters<EditorCommandsContextValue['focusNonTextBlock']>) =>
      value.focusNonTextBlock(...args),
  );
  const captureInsertionTarget = useMemoizedFn(
    (
      ...args: Parameters<
        NonNullable<EditorCommandsContextValue['captureInsertionTarget']>
      >
    ) => value.captureInsertionTarget?.(...args) ?? null,
  );
  const hasCaptureInsertionTarget = value.captureInsertionTarget !== undefined;
  const actions = useMemo<EditorActionsContextValue>(
    () => ({
      getBlocks,
      getBlock,
      getRootBlockInstances: value.getRootBlockInstances,
      updateBlocks,
      updateBlock,
      setHasChangesTrue,
      setFocusedBlockId,
      deleteSelectedBlock,
      moveBlock,
      focusNonTextBlock,
      captureInsertionTarget: hasCaptureInsertionTarget
        ? captureInsertionTarget
        : undefined,
      runtime: value.runtime,
      isBlockDeletable: value.isBlockDeletable,
    }),
    [
      getBlocks,
      getBlock,
      value.getRootBlockInstances,
      updateBlocks,
      updateBlock,
      setHasChangesTrue,
      setFocusedBlockId,
      deleteSelectedBlock,
      moveBlock,
      focusNonTextBlock,
      captureInsertionTarget,
      hasCaptureInsertionTarget,
      value.runtime,
      value.isBlockDeletable,
    ],
  );
  const Scope =
    useOptionalRteHost()?.widgetRegistry.getByKey('text')?.textBlocks?.Scope ??
    React.Fragment;
  return (
    <EditorCommandsContext.Provider value={value}>
      <EditorActionsContext.Provider value={actions}>
        <EditorBlocksContext.Provider value={value.blocks}>
          <Scope>{children}</Scope>
        </EditorBlocksContext.Provider>
      </EditorActionsContext.Provider>
    </EditorCommandsContext.Provider>
  );
}

export function useEditorBlocks() {
  const blocks = useContext(EditorBlocksContext);
  if (!blocks) {
    throw new Error(
      'useEditorBlocks must be used within EditorCommandsProvider',
    );
  }
  return blocks;
}

/**
 * 仅执行编辑命令时使用；与 useEditorCommands 共用 Provider，是命令子集。
 * 不订阅 blocks / focusedBlockId，文档内容、顺序或焦点变化不会通过此 Context 触发重绘。
 * 在事件回调中用 getBlocks() 读取最新文档；runtime、删除策略等能力变化仍会通知消费者。
 * 渲染依赖文档或焦点时改用 useEditorCommands，勿用 getBlocks() 代替响应式 blocks。
 *
 * @example
 * const { deleteSelectedBlock } = useEditorActions();
 * // 按钮事件：onPress={deleteSelectedBlock}
 */
export function useEditorActions(): EditorActionsContextValue {
  const actions = useContext(EditorActionsContext);
  if (!actions) {
    throw new Error(
      'useEditorActions must be used within EditorCommandsProvider',
    );
  }
  return actions;
}

/**
 * 渲染需要随文档或焦点更新时使用，返回响应式 blocks / focusedBlockId 及编辑命令。
 * 会订阅完整状态；仅在事件回调里执行命令的组件优先使用 useEditorActions。
 * 两者职责不同，不要将所有调用机械替换为 useEditorActions。
 *
 * @example
 * const { blocks, focusedBlockId } = useEditorCommands();
 * const focusedBlock = blocks.find(block => block.id === focusedBlockId);
 */
export function useEditorCommands(): EditorCommandsContextValue & {
  getBlocks(): EditorBlock[];
} {
  const ctx = useContext(EditorCommandsContext);
  if (!ctx) {
    throw new Error(
      'useEditorCommands must be used within EditorCommandsProvider',
    );
  }
  return { ...ctx, getBlocks: ctx.getBlocks ?? (() => ctx.blocks) };
}
