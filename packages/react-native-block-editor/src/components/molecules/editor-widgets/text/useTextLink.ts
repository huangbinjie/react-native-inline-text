/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls: Link.
 */
import { useCallback } from 'react';

import type { EditorTextBlock } from "./types";
import type { EditorTextLinkDraft } from "../../editor/edit/types";
import {
  applyLinkToTextRuns,
  getLinkRangeAtSelection,
  reconcileTextRunsWithPlainText,
} from "../../editor/edit/utils/index";

import { generateId } from '../../editor/utils/random';
import type { TextFormatSession } from './useTextFormatSession';

export function useTextLink(session: TextFormatSession) {
  const {
    drawerSelectionRef,
    selectedTextSelection,
    keepEditingTextOnDrawerBlurRef,
    setLinkDrawerVisible,
    requestSelectedTextFocus,
    updateBlocks,
    setHasChangesTrue,
    focusedBlock,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    nativeRef,
  } = session;

  // -----------------------------------------------------------------------
  // handleSubmitLink — link 抽屉的 submit
  // -----------------------------------------------------------------------
  const handleSubmitLink = useCallback(
    (nextDraft: EditorTextLinkDraft) => {
      const cachedSelection =
        drawerSelectionRef.current ??
        selectedTextSelection ??
        // 嵌套输入的选区可能不在上述三个来源中（TextWidget 嵌套 input 通过
        // internalSelectionRef 管理选区，不一定推到 registry），
        // 从 handle 直接获取作为兜底。
        (isControllerManagedInput
          ? (focusedBlock?.getSelection?.() ?? null)
          : null);

      if (!selectedTextBlock) {
        return;
      }
      if (!cachedSelection) {
        return;
      }

      const nextLink = {
        ...nextDraft,
        key: nextDraft.key ?? generateId(),
        text: nextDraft.text.trim(),
        url: nextDraft.url.trim(),
      };

      if (!nextLink.text || (!nextLink.url && !nextLink.sourceNode)) {
        return;
      }

      const resolvedRange =
        getLinkRangeAtSelection(selectedTextBlock.data.runs, cachedSelection) ??
        cachedSelection;
      const applyLink = (
        block: EditorTextBlock,
        selectionData = block.data,
      ): EditorTextBlock => {
        const { runs, style, text } = block.data;
        const { start, end } = resolvedRange;
        const selectedText = selectionData.text.slice(start, end);
        const replacesText =
          start === end ||
          Boolean(selectedText && selectedText !== nextLink.text);
        const nextText = replacesText
          ? selectionData.text.slice(0, start) +
            nextLink.text +
            selectionData.text.slice(end)
          : selectionData.text;
        const replacementRange = replacesText
          ? { start, end: start + nextLink.text.length }
          : resolvedRange;
        const nextRuns = replacesText
          ? reconcileTextRunsWithPlainText({
              fallbackStyle: style,
              nextText,
              previousRuns: runs,
              previousSelection: resolvedRange,
              previousText: text,
            })
          : runs;

        return {
          ...block,
          dirty: true,
          data: {
            ...block.data,
            runs: applyLinkToTextRuns(
              nextRuns,
              replacementRange,
              nextLink,
              style,
            ),
            text: nextText,
          },
        };
      };

      const input = nativeRef.current;
      setHasChangesTrue();

      const nextBlock = applyLink(selectedTextBlock);
      if (isControllerManagedInput) {
        persistRegionData(nextBlock);
      } else {
        updateBlocks(currentBlocks =>
          currentBlocks.map(block =>
            block.id === selectedTextBlock.id && block.widgetKey === 'text'
              ? applyLink(
                  block as EditorTextBlock,
                  input ? selectedTextBlock.data : undefined,
                )
              : block,
          ),
        );
        keepEditingTextOnDrawerBlurRef.current = false;
      }
      const caret = resolvedRange.start + nextLink.text.length;
      input?.replaceDocument(nextBlock.data, { start: caret, end: caret });

      drawerSelectionRef.current = null;
      setLinkDrawerVisible(false);
      if (input && !isControllerManagedInput) input.focus();
      else requestSelectedTextFocus();
    },
    [
      selectedTextBlock,
      isControllerManagedInput,
      nativeRef,
      focusedBlock,
      drawerSelectionRef,
      selectedTextSelection,
      setHasChangesTrue,
      updateBlocks,
      setLinkDrawerVisible,
      requestSelectedTextFocus,
      keepEditingTextOnDrawerBlurRef,
      persistRegionData,
    ],
  );
  return { handleSubmitLink };
}
