/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls: BlockStyles.
 */
import { useCallback } from 'react';

import type { EditorTextBlock } from "./types";
import { getEditorParagraphLineHeight } from "../../editor/constants";
import {
  type AppliedInlineStylePatch,
  isWholeBlockInlineStyleActive,
} from "../../editor/core/text/text-runs";
import { applyUniformStyleToWholeBlock } from "../../editor/edit/utils/index";

import type { WholeBlockStyleUpdater } from './textFormatHelpers';
import type { TextFormatSession } from './useTextFormatSession';

export function useTextBlockStyles(session: TextFormatSession) {
  const {
    updateBlocks,
    setHasChangesTrue,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    drawerSetSelection,
    runEnrichedTypographyCommand,
  } = session;

  // --- 内部命令实现（从 useTextBlockCommands 迁入） ---

  const applyWholeBlockUniformStyle = useCallback(
    (
      updater: WholeBlockStyleUpdater,
      appliedOverride?: AppliedInlineStylePatch,
      explicitColor?: boolean,
    ) => {
      if (!selectedTextBlock) return;

      setHasChangesTrue();
      if (isControllerManagedInput) {
        const nextBlock = applyUniformStyleToWholeBlock(
          selectedTextBlock,
          updater,
          appliedOverride,
          explicitColor,
        );
        persistRegionData(nextBlock);
        return;
      }

      updateBlocks(currentBlocks =>
        currentBlocks.map(block =>
          block.id === selectedTextBlock.id && block.widgetKey === 'text'
            ? applyUniformStyleToWholeBlock(
                block as EditorTextBlock,
                updater,
                appliedOverride,
                explicitColor,
              )
            : block,
        ),
      );
    },
    [
      isControllerManagedInput,
      persistRegionData,
      selectedTextBlock,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  // Apply the same block style to the document and its mounted input.
  const runWholeBlockInlineToggle = useCallback(
    (styleKey: 'bold' | 'italic' | 'strikethrough' | 'underline') => {
      if (!selectedTextBlock) {
        return;
      }

      const baseline = isWholeBlockInlineStyleActive(
        selectedTextBlock.data.runs,
        selectedTextBlock.data.text.length,
        selectedTextBlock.data.style,
        selectedTextBlock.data.appliedInlineStyle,
        styleKey,
      );
      const next = !baseline;
      const updateStyle = (current: typeof selectedTextBlock.data.style) => ({
        ...current,
        ...(styleKey === 'bold' && { fontWeight: undefined }),
        [styleKey]: next,
      });

      // 1. 更新 React state：仅把 toggle 字段写入 appliedInlineStyle
      //    （其它三项保留原值，避免把 typing 来源的 block.style.bold 等误提升
      //    为段落级 applied）。runs + block.style 仍整体覆盖到 next。
      applyWholeBlockUniformStyle(updateStyle, { [styleKey]: next });

      runEnrichedTypographyCommand((ref, selection) => {
        const nextBlock = applyUniformStyleToWholeBlock(
          selectedTextBlock,
          updateStyle,
          { [styleKey]: next },
        );
        // setValue 会重置 textStorage 并 caret 跳到 0；恢复 toggle 前的 caret 位置
        // （采自命令开始前的当前选区快照），保持 collapsed 状态。
        // **不应选为全选 {0, textLength}**：toolbar 入口下选区变 range 会污染后续
        // toggle 走 inline XOR 路径，且与抽屉关闭后用户期望看到光标在原位置不一致。
        const caretPos = Math.min(
          selection?.start ?? selectedTextBlock.data.text.length,
          selectedTextBlock.data.text.length,
        );
        ref.replaceDocument(nextBlock.data, { start: caretPos, end: caretPos });
        drawerSetSelection(ref, caretPos, caretPos);
      });
    },
    [
      applyWholeBlockUniformStyle,
      drawerSetSelection,
      runEnrichedTypographyCommand,
      selectedTextBlock,
    ],
  );

  const handleSelectTypographyFontFamily = useCallback(
    (fontFamily: string) => {
      // The block's font prop refreshes the native input using its existing HTML
      // and keeps its selection. Replacing HTML here would use the old font config.
      applyWholeBlockUniformStyle(style => ({ ...style, fontFamily }));
    },
    [applyWholeBlockUniformStyle],
  );

  const handleSelectTypographyFontSize = useCallback(
    (fontSize: number) => {
      if (!selectedTextBlock) {
        return;
      }

      const lineHeight = getEditorParagraphLineHeight(fontSize);
      const updateFontSize = (block: EditorTextBlock): EditorTextBlock => ({
        ...block,
        dirty: true,
        data: {
          ...block.data,
          // 自定义字号不再保留 Title/Heading/Subheading 的 heading 语义；否则
          // native 和保存层会按 heading 预设字号覆盖用户刚选的字号。
          heading: null,
          runs: block.data.runs.map(run => ({
            ...run,
            style: {
              ...run.style,
              fontSize,
              lineHeight,
            },
          })),
          style: {
            ...block.data.style,
            fontSize,
            lineHeight,
          },
        },
      });

      const nextBlock = updateFontSize(selectedTextBlock);
      setHasChangesTrue();
      if (isControllerManagedInput) {
        persistRegionData(nextBlock);
      } else {
        updateBlocks(currentBlocks =>
          currentBlocks.map(block =>
            block.id === selectedTextBlock.id && block.widgetKey === 'text'
              ? updateFontSize(block as EditorTextBlock)
              : block,
          ),
        );
      }

      runEnrichedTypographyCommand((ref, selection) => {
        const caretPos = Math.min(
          selection?.start ?? nextBlock.data.text.length,
          nextBlock.data.text.length,
        );
        ref.replaceDocument(nextBlock.data, { start: caretPos, end: caretPos });
        drawerSetSelection(ref, caretPos, caretPos);
      });
    },
    [
      drawerSetSelection,
      isControllerManagedInput,
      persistRegionData,
      runEnrichedTypographyCommand,
      selectedTextBlock,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  const handleTypographyToggleBold = useCallback(
    () => runWholeBlockInlineToggle('bold'),
    [runWholeBlockInlineToggle],
  );

  const handleTypographyToggleItalic = useCallback(
    () => runWholeBlockInlineToggle('italic'),
    [runWholeBlockInlineToggle],
  );

  const handleTypographyToggleStrikethrough = useCallback(
    () => runWholeBlockInlineToggle('strikethrough'),
    [runWholeBlockInlineToggle],
  );

  const handleTypographyToggleUnderline = useCallback(
    () => runWholeBlockInlineToggle('underline'),
    [runWholeBlockInlineToggle],
  );
  return {
    applyWholeBlockUniformStyle,
    handleSelectTypographyFontFamily,
    handleSelectTypographyFontSize,
    runWholeBlockInlineToggle,
    handleTypographyToggleBold,
    handleTypographyToggleItalic,
    handleTypographyToggleStrikethrough,
    handleTypographyToggleUnderline,
  };
}
