/**
 * `block-insertion` — 把新 block 列表插入到 editor 当前位置（拆分文本块
 * 或在 selectedBlockId 之后追加），**只做纯计算**，不触碰 React state。
 *
 * 由 `RichTextEditor.insertBlocksAtCurrentLocation` 抽取而来。
 *
 * 主组件仍然负责：
 *  - 写回 `blocks`、`selectedBlockId`、`editingTextBlockId`
 *  - 调用 `setBlockTextSelection` / `setFocusRequestKey`（来自 selection hook）
 *  - 标记 hasChanges
 *
 * 这里只回答：给定当前 blocks + 各类选中状态，**应该插入成什么样子**，
 * 以及插入完毕后**应该把焦点放到哪个 block、哪个选区**。
 */
import { splitTextBlockAtSelection } from "../../core/text/text-runs";
import type { EditorTextSelectionRange } from "../../core/text/types";

import type { EditorBlock, EditorTextBlock } from '../types';
import { createTextBlock } from './builder';

/** 检查 block 是否为空的 text block（text 为空且无 runs）。 */
function isEmptyTextBlock(block: EditorBlock<unknown>): boolean {
  return (
    block.widgetKey === 'text' &&
    !(block as EditorTextBlock).data.text.trim() &&
    !(block as EditorTextBlock).data.runs?.length
  );
}

export interface BlockInsertionOptions {
  /**
   * 长按文本工具栏插入媒体时为 true：直接追加到当前块之后，
   * 不尝试把当前文本块在选区处拆成 before/after 两段。
   */
  appendAfterCurrentBlock?: boolean;
  /**
   * 拆分后是否在尾部补一个空的 text block（例如保证后续 cursor 有处可去）。
   */
  ensureTrailingTextBlock?: boolean;
  /**
   * 非文本块光标态下插入时，用于定位插入位置的 block ID。
   * 与 cursorSide 配合使用：cursorSide === 'left' → 在该块之前插入；
   * 'right' 或省略 → 在该块之后插入。
   * 此字段仅控制位置计算，不触发视觉选中态。
   */
  cursorFocusBlockId?: string | null;
  /**
   * 非文本块光标态下插入时，光标位于块的哪一侧。
   * 'left' → 在该块之前插入；'right' 或省略 → 在该块之后插入。
   */
  cursorSide?: 'left' | 'right';
  /**
   * 把焦点切到新插入的第一个 text block（start=0, end=0）。
   */
  focusInsertedTextBlock?: boolean;
  /**
   * 把焦点切到拆分后的 afterBlock（或补出的 trailingTextBlock）。
   */
  focusTrailingTextBlock?: boolean;
  /** Keep the newly inserted block selected instead of focusing a text region. */
  selectInsertedBlock?: boolean;
}

export interface BlockInsertionResult {
  /** 插入完成后的整段 block 列表（不可变新数组）。 */
  blocks: EditorBlock<unknown>[];
  /** 写入到 selectedBlockId 的下一值。 */
  nextSelectedId: string | null;
  /** 写入到 editingTextBlockId 的下一值（null 代表不进入文本编辑）。 */
  nextEditingId: string | null;
  /** 聚焦块需要恢复的选区，仅当 nextEditingId !== null 时有效。 */
  nextSelection: EditorTextSelectionRange | null;
}

/**
 * 计算把 `nextBlocks` 插入到 editor 当前位置的最终状态。
 *
 * 决策树（与原 inline 逻辑保持一致）：
 *
 *  1. 若 !appendAfterCurrentBlock，且当前 editing 的块是 text 块、有
 *     selection，且 editingTextBlockId === selectedBlockId：在选区处拆分
 *     当前块，把 nextBlocks 嵌到 before/after 之间；按 options 决定焦点。
 *  2. 否则在 selectedBlockId 之后（找不到则末尾）追加 nextBlocks，
 *     按 options.focusInsertedTextBlock 决定焦点。
 */
export function computeBlockInsertion(
  currentBlocks: EditorBlock<unknown>[],
  editingTextBlockId: string | null,
  selectedBlockId: string | null,
  selectedTextSelection: EditorTextSelectionRange | null,
  nextBlocks: EditorBlock<unknown>[],
  options: BlockInsertionOptions = {},
): BlockInsertionResult {
  // 默认：选中新增块的最后一块，不进入编辑态。
  const fallbackSelectedId = nextBlocks.at(-1)?.id ?? null;
  let nextSelectedId: string | null = fallbackSelectedId;
  let nextEditingId: string | null = null;
  let nextSelection: EditorTextSelectionRange | null = null;

  if (!nextBlocks.length) {
    return {
      blocks: currentBlocks,
      nextSelectedId,
      nextEditingId,
      nextSelection,
    };
  }

  const activeEditingBlock = currentBlocks.find(
    block => block.id === editingTextBlockId,
  );

  const shouldSplit =
    !options.appendAfterCurrentBlock &&
    activeEditingBlock?.widgetKey === 'text' &&
    Boolean(selectedTextSelection) &&
    activeEditingBlock.id === selectedBlockId;

  // ---------------- 分支 1：在选区处拆分嵌入 ----------------
  if (shouldSplit && activeEditingBlock) {
    const editingBlock = activeEditingBlock as EditorTextBlock;
    const { afterBlock, beforeBlock } = splitTextBlockAtSelection(
      editingBlock,
      selectedTextSelection as EditorTextSelectionRange,
    );

    const trailingTextBlock =
      options.ensureTrailingTextBlock && !afterBlock
        ? createTextBlock('')
        : null;

    const focusedInsertedTextBlock =
      options.focusInsertedTextBlock && nextBlocks[0]?.widgetKey === 'text'
        ? nextBlocks[0]
        : null;

    const focusedTrailingTextBlock =
      options.focusTrailingTextBlock &&
      (afterBlock ?? trailingTextBlock)?.widgetKey === 'text'
        ? (afterBlock ?? trailingTextBlock)
        : null;

    const focusTargetBlock =
      focusedInsertedTextBlock ?? focusedTrailingTextBlock;

    if (focusTargetBlock?.widgetKey === 'text') {
      nextSelectedId = focusTargetBlock.id;
      nextEditingId = focusTargetBlock.id;
      nextSelection = { end: 0, start: 0 };
    }

    const editingIndex = currentBlocks.findIndex(
      block => block.id === editingBlock.id,
    );
    const newBlocks: EditorBlock<unknown>[] = [
      ...currentBlocks.slice(0, editingIndex),
      ...(beforeBlock ? [beforeBlock] : []),
      ...nextBlocks,
      ...(afterBlock ? [afterBlock] : []),
      ...(trailingTextBlock ? [trailingTextBlock] : []),
      ...currentBlocks.slice(editingIndex + 1),
    ];

    return {
      blocks: newBlocks,
      nextSelectedId,
      nextEditingId,
      nextSelection,
    };
  }

  // ---------------- 分支 2：在选中块之后追加 ----------------
  // cursorFocusBlockId 优先于 selectedBlockId（光标态下不触发视觉选中态）。
  const focusBlockId = options.cursorFocusBlockId ?? selectedBlockId;
  const selectedIndex = focusBlockId
    ? currentBlocks.findIndex(block => block.id === focusBlockId)
    : -1;

  // 空行替换逻辑：若当前选中块是空 text，且插入的是非 text block（如 table），
  // 则替换空行而非在其后追加。
  const selectedBlock =
    selectedIndex >= 0 ? currentBlocks[selectedIndex] : null;
  const isReplacingEmptyBlock =
    selectedBlock != null &&
    isEmptyTextBlock(selectedBlock) &&
    nextBlocks.some(b => b.widgetKey !== 'text');

  let insertIndex: number;
  let newBlocks: EditorBlock<unknown>[];

  if (isReplacingEmptyBlock && selectedIndex >= 0) {
    // 替换空行：移除空 text block，插入新 block
    insertIndex = selectedIndex;
    newBlocks = [
      ...currentBlocks.slice(0, insertIndex),
      ...nextBlocks,
      ...currentBlocks.slice(insertIndex + 1),
    ];
  } else {
    // cursorSide === 'left' → 在该块之前插入；否则在之后插入
    insertIndex =
      selectedIndex < 0
        ? currentBlocks.length
        : options.cursorSide === 'left'
          ? selectedIndex
          : selectedIndex + 1;

    newBlocks = [
      ...currentBlocks.slice(0, insertIndex),
      ...nextBlocks,
      ...currentBlocks.slice(insertIndex),
    ];
  }

  const focusedInsertedTextBlock =
    options.focusInsertedTextBlock && nextBlocks[0]?.widgetKey === 'text'
      ? nextBlocks[0]
      : null;

  let focusTargetBlock = focusedInsertedTextBlock;
  if (!focusTargetBlock && options.focusTrailingTextBlock) {
    const followingIndex = insertIndex + nextBlocks.length;
    const following = newBlocks[followingIndex];
    if (following?.widgetKey === 'text') {
      focusTargetBlock = following;
    } else if (options.ensureTrailingTextBlock) {
      focusTargetBlock = createTextBlock('');
      newBlocks.splice(followingIndex, 0, focusTargetBlock);
    }
  }

  if (focusTargetBlock) {
    nextSelectedId = focusTargetBlock.id;
    nextEditingId = focusTargetBlock.id;
    nextSelection = { end: 0, start: 0 };
  }

  return {
    blocks: newBlocks,
    nextSelectedId,
    nextEditingId,
    nextSelection,
  };
}
