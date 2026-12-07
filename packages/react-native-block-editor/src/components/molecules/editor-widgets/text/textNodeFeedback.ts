/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node formatting normalization around native run feedback.
 */
import React from 'react';

import type { EditorTextBlock } from "./types";
import {
  type BlockData,
  type EditorBlockRegistryActions,
} from "../../editor/core/context/EditorBlockRegistryContext";
import type { WidgetDataAccess } from "../../editor/core/registry/types";
import { EditableTextRegionController } from "../../editor/core/runtime/EditableTextRegionController";
import type { InlineTextDocumentChange } from "../../editor/core/text/inlineTextInputTypes";
import { areRunsInlineContentEqual } from "../../editor/core/text/text-runs";
import type { EditorTextSelectionRange } from "../../editor/edit/types";

import { mergeListLevelMetadata } from './textNodeData';

export function createTextNodeChangeHandler(context: {
  block: EditorTextBlock;
  blockRef: React.RefObject<EditorTextBlock>;
  blockRegistryRef: React.RefObject<EditorBlockRegistryActions>;
  blockHandle: EditableTextRegionController;
  internalSelectionRef: React.RefObject<EditorTextSelectionRange | null>;
  updateData: WidgetDataAccess<EditorTextBlock['data']>['updateData'];
  blockToData: (block: EditorTextBlock) => BlockData;
}) {
  const {
    block,
    blockRef,
    blockRegistryRef,
    blockHandle,
    internalSelectionRef,
    updateData,
    blockToData,
  } = context;
  return (_blockId: string, change: InlineTextDocumentChange) => {
    const currentBlock = blockRef.current;
    const { runs, selection, text: nextText } = change;
    internalSelectionRef.current = selection;
    let updatedData: EditorTextBlock['data'] | undefined;
    updateData(
      data => {
        if (
          data.text === nextText &&
          areRunsInlineContentEqual(data.runs, runs)
        ) {
          return data;
        }
        updatedData = mergeListLevelMetadata({
          ...data,
          runs,
          text: nextText,
        });
        return updatedData;
      },
      { coalesce: 'text' },
    );
    if (updatedData) {
      const nextBlock = { ...currentBlock, data: updatedData };
      blockRef.current = nextBlock;
      blockRegistryRef.current.pushData(
        block.id,
        blockToData(nextBlock),
        blockHandle,
      );
    }
    blockRegistryRef.current.pushSelection(block.id, selection, blockHandle);
  };
}
