/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls: Colors.
 */
import { useCallback } from 'react';

import type { EditorTextBlock } from "./types";
import { applyStyleToTextRuns } from "../../editor/core/text/text-runs";
import type { EditorTextSelectionRange } from "../../editor/edit/types";
import { applyUniformStyleToWholeBlock } from "../../editor/edit/utils/index";

import type { useTextBlockStyles } from './useTextBlockStyles';
import type { TextFormatSession } from './useTextFormatSession';

export function useTextColors(
  session: TextFormatSession,
  styles: ReturnType<typeof useTextBlockStyles>,
) {
  const {
    drawerSelectionRef,
    selectedTextSelection,
    postFocusTypingColorRef,
    updateBlocks,
    setHasChangesTrue,
    focusedBlock,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    nativeRef,
    drawerSetSelection,
    runEnrichedTypographyCommand,
  } = session;
  const { applyWholeBlockUniformStyle } = styles;

  const applyColorToInlineRange = useCallback(
    (range: EditorTextSelectionRange, color: string | undefined) => {
      if (!selectedTextBlock) return;
      setHasChangesTrue();
      const nextRuns = applyStyleToTextRuns(
        selectedTextBlock.data.runs,
        range,
        current => ({
          ...current,
          color,
        }),
        color != null,
      );
      if (isControllerManagedInput) {
        persistRegionData({
          ...selectedTextBlock,
          dirty: true,
          data: { ...selectedTextBlock.data, runs: nextRuns },
        });
        return;
      }

      updateBlocks(currentBlocks =>
        currentBlocks.map(block => {
          if (block.id !== selectedTextBlock.id || block.widgetKey !== 'text') {
            return block;
          }
          const textBlock = block as EditorTextBlock;
          return {
            ...textBlock,
            dirty: true,
            data: {
              ...textBlock.data,
              runs: applyStyleToTextRuns(
                textBlock.data.runs,
                range,
                current => ({ ...current, color }),
                color != null,
              ),
            },
          };
        }),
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

  /**
   * 智能改色。根据抽屉打开瞬间的 selection 是否折叠分流：
   *
   * **collapsed**: 走原 block-level（整段 runs + block.style 同步更新），保持
   * 与 BIUS 语义对齐。
   *
   * **range**: 只对区间内 runs 涂抹 color，不动 `block.style.color`；如把
   * block.style.color 也改了，会把未选中部分的औसत色拉成新色 —— 与 "选什么改什么"
   * 心智相反。
   *
   * 两条路径均走 setValue 反推 native textStorage；并在 setValue 完成后调
   * `setTextAlignment(prevAlign)` **防御性重建 paragraphStyle.alignment** ——
   * 实测 setValue 在某些 iOS enriched 版本上不能从 HTML 中重新 attach
   * text-align:center / right 到 paragraphStyle.alignment，导致用户原本居中的
   * 段落 setValue 后显示为左对齐，但 toolbar 高亮仍提示「居中」。明确把当前
   * 块的 align 重新 attach 一次可避免这个视觉/状态不一致 bug。
   */
  /**
   * 整段涂色：**不看光标、不看选区**，把整个文本块（block.style + 所有 runs）
   * 统一改成目标色。Format 抽屉 color 入口专用。
   *
   * 走 setValue 反推 native textStorage（enriched 不暴露 setTextColor）；
   * setValue 会把整块 textStorage 用新色重建，caret 落在原位置，prev-char
   * 自然是新色，后续输入继承新色，无需 typingAttributes 软状态。
   */
  const applyWholeBlockColor = useCallback(
    (color: string | undefined) => {
      if (!selectedTextBlock) {
        return;
      }

      const previousAlign = selectedTextBlock.data.style.align;

      // 1. React state：整块 block.style + 所有 runs 统一涂色。
      applyWholeBlockUniformStyle(
        current => ({ ...current, color }),
        undefined,
        color != null,
      );

      // 2. 反向同步到当前 region 的 native textStorage。
      runEnrichedTypographyCommand(ref => {
        const nextBlock = applyUniformStyleToWholeBlock(
          selectedTextBlock,
          current => ({ ...current, color }),
          undefined,
          color != null,
        );

        ref.replaceDocument(nextBlock.data);
        // setValue 后显式 reposition caret，避免 iOS 空段刷新 typingAttributes
        // 时失落 heading/color（详见 hook 头部注释）。
        const nextCaretPosition = Math.min(
          drawerSelectionRef.current?.end ?? selectedTextSelection?.end ?? 0,
          nextBlock.data.text.length + 1,
        );
        drawerSetSelection(ref, nextCaretPosition, nextCaretPosition);

        // 防御性重 attach alignment（同 applyColor：setValue 可能丢 align）。
        if (previousAlign && previousAlign !== 'left') {
          ref.setTextAlignment(previousAlign);
        }
      });
    },
    [
      applyWholeBlockUniformStyle,
      drawerSelectionRef,
      drawerSetSelection,
      runEnrichedTypographyCommand,
      selectedTextBlock,
      selectedTextSelection,
    ],
  );

  const applyColor = useCallback(
    (color: string | undefined) => {
      if (!selectedTextBlock) {
        return;
      }

      // 缓存的 selection 是抽屉打开瞬间的光标位置；collapsed 与否决定作用范围。
      const cachedSelection =
        drawerSelectionRef.current ?? selectedTextSelection;
      const isRangeSelection =
        cachedSelection !== null &&
        cachedSelection !== undefined &&
        cachedSelection.start !== cachedSelection.end;

      // collapsed → 整块涂抹（复用 applyWholeBlockColor）。
      if (!isRangeSelection || !cachedSelection) {
        applyWholeBlockColor(color);
        return;
      }

      const previousAlign = selectedTextBlock.data.style.align;

      // range → 仅对区间内 runs 涂色，block.style 不动。
      applyColorToInlineRange(cachedSelection, color);

      // 反向同步到 native textStorage —— enriched 不暴露 setTextColor,
      // 必须把新 HTML setValue() 进去让原生重新解析渲染。
      runEnrichedTypographyCommand(ref => {
        // setValue 之前本地 patch 一份 nextBlock（与上面 applyColorToInlineRange
        // 写回 React state 的纯函数等价）—— 因为 useCallback 闭包的
        // selectedTextBlock.runs 仍是这次调用前的旧值。
        const nextBlock: typeof selectedTextBlock = {
          ...selectedTextBlock,
          dirty: true,
          data: {
            ...selectedTextBlock.data,
            // 仅对区间内 runs 涂色，block.style 不动（与 applyColorToInlineRange 同一语义）。
            runs: applyStyleToTextRuns(
              selectedTextBlock.data.runs,
              cachedSelection,
              style => ({ ...style, color }),
              color != null,
            ),
            style: selectedTextBlock.data.style,
          },
        };

        ref.replaceDocument(nextBlock.data);
        const nextCaretPosition = Math.min(
          drawerSelectionRef.current?.end ?? selectedTextSelection?.end ?? 0,
          nextBlock.data.text.length + 1,
        );
        // 走 drawerSetSelection 把 {nextCaret, nextCaret} 入 expected 集合
        // 避免后续 onChangeSelection 被误判为「用户切选区」关 color 抽屉。
        drawerSetSelection(ref, nextCaretPosition, nextCaretPosition);

        // 防御性重 attach alignment（详见 applyWholeBlockColor 注释）。
        if (previousAlign && previousAlign !== 'left') {
          ref.setTextAlignment(previousAlign);
        }
      });
    },
    [
      applyColorToInlineRange,
      applyWholeBlockColor,
      drawerSelectionRef,
      drawerSetSelection,
      runEnrichedTypographyCommand,
      selectedTextBlock,
      selectedTextSelection,
    ],
  );

  // -----------------------------------------------------------------------
  // applyColorSelectionAware — color 抽屉的 submit/remove
  // -----------------------------------------------------------------------
  const applyColorSelectionAware = useCallback(
    (color: string | undefined) => {
      const cachedSelection =
        drawerSelectionRef.current ??
        focusedBlock?.getSelection?.() ??
        selectedTextSelection;

      if (!cachedSelection) {
        return;
      }

      if (!selectedTextBlock) {
        return;
      }
      const isCollapsed = cachedSelection.start === cachedSelection.end;
      if (isCollapsed) {
        const effectiveColor =
          color ?? selectedTextBlock.data.style.color ?? '#000000';
        nativeRef.current?.setTypingColor(effectiveColor);
        postFocusTypingColorRef.current = effectiveColor;
        return;
      }

      // range → 仅对区间内 runs 涂色，block.style 不动。
      const previousAlign = selectedTextBlock.data.style.align;
      applyColorToInlineRange(cachedSelection, color);

      // 反向同步到 native textStorage —— enriched 不暴露 setTextColor,
      // 必须把新 HTML setValue() 进去让原生重新解析渲染。
      runEnrichedTypographyCommand(ref => {
        const nextBlock: typeof selectedTextBlock = {
          ...selectedTextBlock,
          dirty: true,
          data: {
            ...selectedTextBlock.data,
            runs: applyStyleToTextRuns(
              selectedTextBlock.data.runs,
              cachedSelection,
              style => ({ ...style, color }),
              color != null,
            ),
            style: selectedTextBlock.data.style,
          },
        };
        ref.replaceDocument(nextBlock.data);
        const nextCaretPosition = Math.min(
          drawerSelectionRef.current?.end ?? selectedTextSelection?.end ?? 0,
          nextBlock.data.text.length + 1,
        );
        drawerSetSelection(ref, nextCaretPosition, nextCaretPosition);

        // 防御性重 attach alignment（详见 applyWholeBlockColor 注释）。
        if (previousAlign && previousAlign !== 'left') {
          ref.setTextAlignment(previousAlign);
        }
      });
    },
    [
      applyColorToInlineRange,
      drawerSelectionRef,
      drawerSetSelection,
      focusedBlock,
      nativeRef,
      postFocusTypingColorRef,
      runEnrichedTypographyCommand,
      selectedTextBlock,
      selectedTextSelection,
    ],
  );
  return {
    applyColorToInlineRange,
    applyWholeBlockColor,
    applyColor,
    applyColorSelectionAware,
  };
}
