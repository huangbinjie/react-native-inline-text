/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls: NodeHeading.
 */
import { useCallback } from 'react';

import type { EditorTypographyPresetId } from "../../editor/core/text/textControls";
import {
  applyHeadingStyleToRuns,
  applyHeadingToSourceNode,
} from "./headingStyle";
import type {
  EditorTextBlock,
  EditorTextHeadingTag,
} from "./types";
import {
  DEFAULT_PARAGRAPH_TEXT_STYLE,
  EDITOR_BODY_FONT_SIZE,
} from "../../editor/constants";
import type {
  EditorBlock,
  EditorTextStyle,
} from "../../editor/edit/types";
import { logDebug } from "../../../../utils/system/logger";

import type { RichTextNode } from '../../editor/types';
import { PRESET_TO_HEADING, findActiveHeadingKey } from './textFormatHelpers';
import type { TextFormatSession } from './useTextFormatSession';

/**
 * 计算 heading 切换后 block.data.sourceNode 的落点：
 * 进入 heading 时清掉 indent（heading 与 indent 互斥），退出时原样保留。
 */
function resolveHeadingSourceNode(
  nextHeading: EditorTextHeadingTag | null,
  nextSourceNode: RichTextNode | undefined,
): RichTextNode | undefined {
  if (!nextHeading) {
    return nextSourceNode;
  }
  return nextSourceNode ? { ...nextSourceNode, indent: undefined } : undefined;
}

export function useTextNodeHeading(
  session: TextFormatSession,
  selectFontSize: (fontSize: number) => void,
) {
  const {
    drawerSelectionRef,
    selectedTextSelection,
    enrichedStyleStates,
    getBlocks,
    updateBlocks,
    setHasChangesTrue,
    focusedBlock,
    blockRegistry,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    activeEnrichedInputRef,
    runEnrichedTypographyCommand,
  } = session;

  // Prime heading state before committing so the editor and history use the same preset.
  const applyBlockHeadingState = useCallback(
    (nextHeading: EditorTextHeadingTag | null) => {
      if (!selectedTextBlock) return;
      const blockId = selectedTextBlock.id;

      const nextRuns = applyHeadingStyleToRuns(
        selectedTextBlock.data.runs,
        nextHeading,
      );
      const nextSourceNode = applyHeadingToSourceNode(
        selectedTextBlock.data.sourceNode,
        nextHeading,
      );
      const headingSourceNode = resolveHeadingSourceNode(
        nextHeading,
        nextSourceNode,
      );
      setHasChangesTrue();
      if (isControllerManagedInput) {
        focusedBlock?.updateData?.({
          heading: nextHeading,
          listType: nextHeading ? null : selectedTextBlock.data.listType,
          listLevel: nextHeading ? undefined : selectedTextBlock.data.listLevel,
          listHost: nextHeading ? undefined : selectedTextBlock.data.listHost,
          blockQuote: nextHeading ? false : selectedTextBlock.data.blockQuote,
          runs: nextRuns,
          sourceNode:
            headingSourceNode as typeof selectedTextBlock.data.sourceNode,
        });
        return;
      }

      updateBlocks(
        currentBlocks =>
          currentBlocks.map(block => {
            if (block.id !== blockId || block.widgetKey !== 'text') {
              return block;
            }
            const textBlock = block as EditorTextBlock;
            return {
              ...textBlock,
              dirty: true,
              data: {
                ...textBlock.data,
                heading: nextHeading,
                listType: nextHeading ? null : textBlock.data.listType,
                listLevel: nextHeading ? undefined : textBlock.data.listLevel,
                listHost: nextHeading ? undefined : textBlock.data.listHost,
                blockQuote: nextHeading ? false : textBlock.data.blockQuote,
                runs: nextRuns,
                sourceNode:
                  headingSourceNode as typeof textBlock.data.sourceNode,
              },
            };
          }),
        { skipHistory: true },
      );
    },
    [
      focusedBlock,
      isControllerManagedInput,
      selectedTextBlock,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  // Update the document and its mounted text buffer from the same heading data.
  const applyBlockHeading = useCallback(
    (
      nextHeading: EditorTextHeadingTag | null,
      blockId: string,
      historyPrevBlocks?: EditorBlock[],
    ) => {
      // 从 registry 实时读取最新 block 数据，不依赖任何闭包变量。
      const handle = blockRegistry.getRegion(blockId);
      if (!handle) return;
      const currentBlock = {
        id: handle.id,
        data: handle.getData() as EditorTextBlock['data'],
        dirty: false,
        widgetKey: 'text' as const,
      };

      const nextRuns = applyHeadingStyleToRuns(
        currentBlock.data.runs,
        nextHeading,
      );
      const nextSourceNode = applyHeadingToSourceNode(
        currentBlock.data.sourceNode,
        nextHeading,
      );
      const headingSourceNode = resolveHeadingSourceNode(
        nextHeading,
        nextSourceNode,
      );

      const prevStyle = currentBlock.data.style;
      const nextStyle: EditorTextStyle =
        nextHeading === null
          ? {
              ...prevStyle,
              // Heading 的加粗是段落预设的一部分；退出到 Body 时不能把
              // Title 的 block.style.bold 留给 native，否则即使 runs 已清掉
              // <b>，输入层仍会按旧的 bold baseline 渲染整段内容。
              bold: false,
              fontSize:
                prevStyle.fontSize &&
                prevStyle.fontSize > DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize!
                  ? DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize
                  : prevStyle.fontSize,
              lineHeight:
                prevStyle.lineHeight &&
                prevStyle.lineHeight > DEFAULT_PARAGRAPH_TEXT_STYLE.lineHeight!
                  ? DEFAULT_PARAGRAPH_TEXT_STYLE.lineHeight
                  : prevStyle.lineHeight,
            }
          : prevStyle;
      const nextAppliedInlineStyle =
        nextHeading === null && currentBlock.data.appliedInlineStyle
          ? {
              ...currentBlock.data.appliedInlineStyle,
              // heading 自带的加粗与 Body 的段落级 B 不能混用；退出 heading
              // 后清掉 B 的块级高亮，避免按钮状态与实际文本样式不一致。
              bold: false,
            }
          : currentBlock.data.appliedInlineStyle;

      const draftNextBlock: typeof currentBlock = {
        ...currentBlock,
        dirty: true,
        data: {
          ...currentBlock.data,
          heading: nextHeading,
          listType: nextHeading ? null : currentBlock.data.listType,
          listLevel: nextHeading ? undefined : currentBlock.data.listLevel,
          listHost: nextHeading ? undefined : currentBlock.data.listHost,
          appliedInlineStyle: nextAppliedInlineStyle,
          runs: nextRuns,
          sourceNode: headingSourceNode as typeof currentBlock.data.sourceNode,
          style: nextStyle,
        },
      };

      setHasChangesTrue();
      if (isControllerManagedInput) {
        persistRegionData(draftNextBlock);
      } else {
        updateBlocks(
          currentBlocks =>
            currentBlocks.map(block =>
              block.id === blockId && block.widgetKey === 'text'
                ? draftNextBlock
                : block,
            ),
          { historyPrevOverride: historyPrevBlocks },
        );
      }

      // 反推 native textStorage
      const ref = activeEnrichedInputRef.current;
      if (ref) {
        const empty = draftNextBlock.data.text.length === 0;
        ref.replaceDocument(draftNextBlock.data);
        const nextCaretPosition = empty
          ? 0
          : Math.min(
              drawerSelectionRef.current?.end ??
                selectedTextSelection?.end ??
                0,
              draftNextBlock.data.text.length,
            );
        logDebug('Editor/Typography', 'Apply heading', {
          regionId: blockId,
          heading: nextHeading,
          textLength: draftNextBlock.data.text.length,
          caret: nextCaretPosition,
        });
        drawerSelectionRef.current = {
          start: nextCaretPosition,
          end: nextCaretPosition,
        };
        ref.setSelection({ start: nextCaretPosition, end: nextCaretPosition });
      }
    },
    [
      activeEnrichedInputRef,
      blockRegistry,
      drawerSelectionRef,
      isControllerManagedInput,
      persistRegionData,
      selectedTextSelection?.end,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  const applyBlockQuote = useCallback(
    (nextBlockQuote: boolean) => {
      if (!selectedTextBlock) return;
      const blockId = selectedTextBlock.id;

      const isEnteringQuoteWithHeadingOrigin =
        nextBlockQuote && selectedTextBlock.data.heading != null;

      const draftNextBlock: typeof selectedTextBlock = {
        ...selectedTextBlock,
        dirty: true,
        data: {
          ...selectedTextBlock.data,
          blockQuote: nextBlockQuote,
          heading: nextBlockQuote ? null : selectedTextBlock.data.heading,
          listType: nextBlockQuote ? null : selectedTextBlock.data.listType,
        },
      };

      setHasChangesTrue();
      if (isControllerManagedInput) {
        persistRegionData(draftNextBlock);
      } else {
        updateBlocks(currentBlocks =>
          currentBlocks.map(block =>
            block.id === blockId && block.widgetKey === 'text'
              ? draftNextBlock
              : block,
          ),
        );
      }

      if (isEnteringQuoteWithHeadingOrigin) {
        const ref = activeEnrichedInputRef.current;
        if (ref) {
          ref.replaceDocument(draftNextBlock.data);
          const nextCaretPosition = Math.min(
            drawerSelectionRef.current?.end ?? selectedTextSelection?.end ?? 0,
            draftNextBlock.data.text.length,
          );
          drawerSelectionRef.current = {
            start: nextCaretPosition,
            end: nextCaretPosition,
          };
          ref.setSelection({
            start: nextCaretPosition,
            end: nextCaretPosition,
          });
        }
      }
    },
    [
      activeEnrichedInputRef,
      drawerSelectionRef,
      isControllerManagedInput,
      persistRegionData,
      selectedTextBlock,
      selectedTextSelection?.end,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  const handleSelectTypographyPreset = useCallback(
    (presetId: EditorTypographyPresetId) => {
      if (!selectedTextBlock) {
        return;
      }

      const targetHeading = PRESET_TO_HEADING[presetId];
      logDebug('Editor/Typography', 'Select preset', {
        regionId: selectedTextBlock.id,
        regionType: focusedBlock?.type,
        presetId,
        currentHeading: selectedTextBlock.data.heading,
        textLength: selectedTextBlock.data.text.length,
      });

      // Native HTML serialization primes empty headings with an invisible run,
      // so preset changes keep their typing attributes before the first character.

      const state = enrichedStyleStates[selectedTextBlock.id];
      // 与 drawer 高亮保持一致：优先用 React state 的 block.heading 作为
      // 当前激活 heading 的 source of truth。native state 在 applyWholeBlockColor
      // 调 ref.replaceDocument(html) 后可能被清空（textStorage 重置 typingAttributes），
      // 导致「点 Title 退出」误判为无需操作。fallback 到 native 只在用户未经过
      // 抽屉直接编辑、还未触发过 setValue 时才有意义。
      const activeHeadingKey =
        selectedTextBlock.data.heading ?? findActiveHeadingKey(state);

      if (targetHeading === null && activeHeadingKey === null) {
        const fontSize =
          selectedTextBlock.data.style.fontSize ?? EDITOR_BODY_FONT_SIZE;
        if (fontSize !== EDITOR_BODY_FONT_SIZE)
          selectFontSize(EDITOR_BODY_FONT_SIZE);
        return;
      }

      const isTargetActive = activeHeadingKey === targetHeading;
      const isBodyExit = targetHeading === null && activeHeadingKey !== null;
      const isExit = isTargetActive || isBodyExit;

      // **进入 heading 方向：先同步 RState，再 setValue 反推**。
      //
      // 历史 bug 链（不要回退此顺序）：
      //   1. 只调 native toggle → 视觉对，但 RState `block.heading` 仍 null；
      //   2. 用户按 Enter → `handleEnterKeySplitBlock` 读 RState null →
      //      split 出两段 body，且 setValue(beforeHtml) 把 native textStorage
      //      里 H1 paragraphStyle 覆盖回 body → 视觉「上面这行又回去了」。
      //
      // 解法：先 `applyBlockHeadingState(targetHeading)` 把 RState 写好
      //（保证 Enter 路径读到的 block.heading 是目标值 + inputTextStyle 提前设好
      // 目标 heading 字号 baseline，防 flicker），再 `applyBlockHeading` 反推
      // setValue，把 `<h1><b>…</b></h1>` 灌进 native textStorage。
      //
      // **为什么改用 setValue、不再用 native toggleH1/H2/H4**（2024 inline-bold
      // 改造）：heading 加粗现在改由 inline `<b>` 承担（`EDITOR_HEADING_HTML_STYLE`
      // 的 `hN.bold=false`，见 constants.ts 注释）。native toggleH1 只 attach
      // 段落字号、不会给内容套 `<b>`，导致 heading 视觉不加粗。改走
      // applyBlockHeading（h3/h5/h6 原本就走这条路、已验证可靠）：
      // `applyHeadingStyleToRuns` 强制 runs bold=true → 序列化出 `<b>` →
      // setValue 后 native 用 inline BoldStyle 渲染稳定 700。setValue 的
      // `<h1>` 标签自带段落样式，无需 native toggle 重复 attach，也就不存在
      // 「setValue 覆盖 toggle paragraphStyle」的旧冲突。
      if (!isExit && targetHeading !== null) {
        // 从 selectedTextBlock（始终最新，来自 focusedBlock.getData() ref）
        // 构建操作前完整 blocks 快照。不能用 blocks prop（闭包过期）。
        const preHeadingBlocks = getBlocks().map(b =>
          b.id === selectedTextBlock.id && b.widgetKey === 'text'
            ? { ...selectedTextBlock }
            : b,
        );
        // Nested controllers commit their state in applyBlockHeading. Avoid a
        // second persistence/history entry for the same preset change.
        if (!isControllerManagedInput) applyBlockHeadingState(targetHeading);
        runEnrichedTypographyCommand(() => {
          // selectedTextBlock 在 handleSelectTypographyPreset 闭包中可能是旧值，
          // 但从 focusedBlock.getData() ref 读取确保是最新的。
          applyBlockHeading(
            targetHeading,
            selectedTextBlock!.id,
            preHeadingBlocks,
          );
        });
        return;
      }

      // 退出标题时，由 applyBlockHeading 同步段落模型和原生输入的样式。
      runEnrichedTypographyCommand(() => {
        if (selectedTextBlock) applyBlockHeading(null, selectedTextBlock.id);
      });
    },
    [
      applyBlockHeading,
      applyBlockHeadingState,
      getBlocks,
      enrichedStyleStates,
      focusedBlock?.type,
      isControllerManagedInput,
      runEnrichedTypographyCommand,
      selectFontSize,
      selectedTextBlock,
    ],
  );

  const handleToggleTypographyQuote = useCallback(() => {
    if (!selectedTextBlock) {
      return;
    }
    const next = selectedTextBlock.data.blockQuote !== true;
    applyBlockQuote(next);
  }, [applyBlockQuote, selectedTextBlock]);
  return {
    applyBlockHeadingState,
    applyBlockHeading,
    applyBlockQuote,
    handleSelectTypographyPreset,
    handleToggleTypographyQuote,
  };
}
