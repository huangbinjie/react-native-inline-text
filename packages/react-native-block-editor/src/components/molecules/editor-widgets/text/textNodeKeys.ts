/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node Enter, Tab and Backspace behavior.
 */
import React from 'react';

import { createTextBlock } from "./textBlockFactory";
import type { EditorTextBlock } from "./types";
import type { EditorBlockRegistryActions } from "../../editor/core/context/EditorBlockRegistryContext";
import type { EditorCommandsContextValue } from "../../editor/core/context/EditorCommandsContext";
import type { EnrichedTextSurface } from "../../editor/core/runtime/EnrichedTextSurface";
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../editor/core/text/constants";
import {
  normalizeTextRuns,
  splitTextBlockAtSelection,
} from "../../editor/core/text/text-runs";

export interface TextNodeEventContext {
  block: EditorTextBlock;
  blockRef: React.RefObject<EditorTextBlock>;
  blockRegistryRef: React.RefObject<EditorBlockRegistryActions>;
  setHasChangesTrue: () => void;
  updateBlocks: EditorCommandsContextValue['updateBlocks'];
  textSurface: EnrichedTextSurface;
  setFocusedBlockId: (id: string | null) => void;
  getBlocks: () => EditorCommandsContextValue['blocks'];
  onIndent?: (delta: 1 | -1) => void;
  focusNonTextBlock: EditorCommandsContextValue['focusNonTextBlock'];
}

export function createTextNodeKeyHandler(context: TextNodeEventContext) {
  const {
    block,
    blockRef,
    blockRegistryRef,
    setHasChangesTrue,
    updateBlocks,
    textSurface,
    setFocusedBlockId,
    getBlocks,
    onIndent,
    focusNonTextBlock,
  } = context;
  const handleEnterKeySplitBlock = (blockId: string): boolean => {
    const handle = blockRegistryRef.current.getRegion(blockId);
    if (!handle) return false;
    const blockData = blockRef.current;
    if (blockData.id !== blockId) return false;

    let selection = handle.getSelection?.() ?? null;
    if (!selection) {
      selection = {
        start: blockData.data.text.length,
        end: blockData.data.text.length,
      };
    }
    selection = {
      end: Math.max(0, Math.min(selection.end, blockData.data.text.length)),
      start: Math.max(0, Math.min(selection.start, blockData.data.text.length)),
    };

    if (blockData.data.listType != null && blockData.data.text.length === 0) {
      const nextSourceNode = blockData.data.sourceNode
        ? { ...blockData.data.sourceNode, indent: undefined }
        : undefined;
      const nextBlock = {
        ...blockData,
        dirty: true,
        data: {
          ...blockData.data,
          listLevel: undefined,
          listHost: undefined,
          listType: null,
          sourceNode: nextSourceNode,
        },
      } satisfies EditorTextBlock;
      setHasChangesTrue();
      updateBlocks(currentBlocks =>
        currentBlocks.map(item =>
          item.id === blockId && item.widgetKey === 'text' ? nextBlock : item,
        ),
      );
      textSurface.replaceDocument(nextBlock.data, { start: 0, end: 0 });
      textSurface.setSelection({ end: 0, start: 0 });
      return true;
    }

    const { afterBlock, beforeBlock } = splitTextBlockAtSelection(
      blockData,
      selection,
    );
    const keepsBeforeBlock = beforeBlock !== null && afterBlock === null;
    const effectiveBeforeBlock = beforeBlock ?? {
      ...createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE),
      // Keep the current native input mounted until the new row takes focus.
      id: blockId,
    };
    const baseAfterBlock =
      afterBlock ?? createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
    const effectiveAfterBlock =
      blockData.data.listType != null
        ? {
            ...baseAfterBlock,
            data: {
              ...baseAfterBlock.data,
              listLevel:
                blockData.data.listLevel ??
                blockData.data.sourceNode?.indent ??
                0,
              listType: blockData.data.listType,
            },
          }
        : baseAfterBlock;

    setHasChangesTrue();
    updateBlocks(currentBlocks => {
      const index = currentBlocks.findIndex(item => item.id === blockId);
      if (index === -1) return currentBlocks;
      const next = [...currentBlocks];
      next.splice(
        index,
        1,
        keepsBeforeBlock ? currentBlocks[index] : effectiveBeforeBlock,
        effectiveAfterBlock,
      );
      return next;
    });

    if (!keepsBeforeBlock) {
      textSurface.replaceDocument(effectiveBeforeBlock.data);
    }
    setFocusedBlockId(effectiveAfterBlock.id);
    return true;
  };
  const focusTextBlockInternal = (targetBlock: EditorTextBlock) => {
    setFocusedBlockId(targetBlock.id);
  };
  const handleKeyPress = (_blockId: string, key: string, shiftKey = false) => {
    if (key === 'Tab') {
      if (block.data.listType != null) {
        onIndent?.(shiftKey ? -1 : 1);
      }
      return;
    }
    if (key === 'Enter' && handleEnterKeySplitBlock(block.id)) return;
    if (key !== 'Backspace') return;

    const currentHandle = blockRegistryRef.current.getRegion(block.id);
    if (!currentHandle) return;
    const currentBlock = blockRef.current;
    const selection = currentHandle.getSelection() ?? {
      start: currentBlock.data.text.length,
      end: currentBlock.data.text.length,
    };

    if (selection.start !== 0 || selection.end !== 0) return;

    const allBlocks = getBlocks();
    const currentIndex = allBlocks.findIndex(item => item.id === block.id);
    if (currentIndex < 0) return;

    if (currentBlock.data.listType != null) {
      const currentListLevel =
        currentBlock.data.listLevel ??
        currentBlock.data.sourceNode?.indent ??
        0;

      // Web Lexical：嵌套 list 项在行首 Backspace 先 outdent 一层；
      // 只有已经在根层的空 list 项才继续走“退出 list”路径。
      if (currentListLevel > 0) {
        const nextListLevel = currentListLevel - 1;
        setHasChangesTrue();
        updateBlocks(items =>
          items.map(item =>
            item.id === block.id && item.widgetKey === 'text'
              ? {
                  ...item,
                  data: {
                    ...(item as EditorTextBlock).data,
                    listLevel: nextListLevel,
                    sourceNode: {
                      ...((item as EditorTextBlock).data.sourceNode ?? {}),
                      indent: nextListLevel,
                    },
                  },
                  dirty: true,
                }
              : item,
          ),
        );
        return;
      }
    }

    if (currentIndex === 0) {
      if (currentBlock.data.text.length !== 0) return;
      const nextBlock = allBlocks[1];
      if (!nextBlock) return;
      setHasChangesTrue();
      updateBlocks(items => items.filter(item => item.id !== block.id));
      if (nextBlock.widgetKey === 'text') {
        setFocusedBlockId(nextBlock.id);
      } else {
        focusNonTextBlock(nextBlock.id, 'left');
      }
      return;
    }

    const previousBlock = allBlocks[currentIndex - 1];
    if (previousBlock.widgetKey !== 'text') {
      const retainsInput = focusNonTextBlock(
        previousBlock.id,
        'right',
        block.id,
      );
      if (!retainsInput && currentBlock.data.text.length === 0) {
        setHasChangesTrue();
        updateBlocks(items => items.filter(item => item.id !== block.id));
      }
      return;
    }
    const previousTextBlock = previousBlock as EditorTextBlock;
    const previousTextLength = previousTextBlock.data.text.length;

    if (currentBlock.data.text.length === 0) {
      if (currentBlock.data.listType != null) {
        setHasChangesTrue();
        updateBlocks(items =>
          items.map(item => {
            if (item.id !== block.id || item.widgetKey !== 'text') {
              return item;
            }
            const textBlock = item as EditorTextBlock;
            return {
              ...textBlock,
              data: {
                ...textBlock.data,
                listLevel: undefined,
                listHost: undefined,
                listType: null,
                sourceNode: textBlock.data.sourceNode
                  ? { ...textBlock.data.sourceNode, indent: undefined }
                  : undefined,
              },
              dirty: true,
            };
          }),
        );
        return;
      }
      focusTextBlockInternal(previousTextBlock);
      setHasChangesTrue();
      requestAnimationFrame(() => {
        updateBlocks(items => items.filter(item => item.id !== block.id));
      });
      return;
    }

    const mergedBlock: EditorTextBlock = {
      ...previousTextBlock,
      dirty: true,
      data: {
        ...previousTextBlock.data,
        runs: normalizeTextRuns([
          ...previousTextBlock.data.runs,
          ...currentBlock.data.runs,
        ]),
        text: previousTextBlock.data.text + currentBlock.data.text,
      },
    };

    setHasChangesTrue();
    updateBlocks(items =>
      items
        .filter(item => item.id !== block.id)
        .map(item => (item.id === previousTextBlock.id ? mergedBlock : item)),
    );
    focusTextBlockInternal(mergedBlock);
    blockRegistryRef.current
      .getRegion(mergedBlock.id)
      ?.replaceDocumentLater?.(mergedBlock.data, {
        end: previousTextLength,
        start: previousTextLength,
      });
  };
  return handleKeyPress;
}
