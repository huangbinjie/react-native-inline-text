/**
 * editor/hooks/useEditorTextSelection — 文本块的选区 / 输入态样式 / focus 请求管理。
 *
 * 集中持有三类纯选区相关内部状态：
 * 1. `textSelections` — 每 block 的 {start,end} 选区（同时维护 ref 以便在
 *    事件同步流程里直接读最新值，避免 React 异步 batching 导致读到旧值）
 * 2. `inputTextStyles` — 每 block 的"输入态"样式（EnrichedTextInput 渲染基准）
 * 3. `focusRequestKey` — 通过自增触发文本块 focus 的命令通道（避免直接持
 *    `activeEnrichedInputRef` 强依赖）
 *
 * 暴露：派生选区/样式/链接、per-block 读写、isSameTextStyle 等"是否同值"
 * 短路判定，以及 syncCollapsedTypingStyle（collapsed → block.data.style 同步）。
 *
 * 不接管：
 * - `selectedBlockId` / `editingTextBlockId`：跨块类型的状态，留在主组件
 * - 焦点协调高层流程：focusTextBlock/createXXX/requestSelectedTextFocus 等
 *   会触碰主组件的 block 选择状态，仍由主组件协调（调用 hook 暴露的 setter）
 *
 * 通过 `getBlocks` 同步查找 blocks 避免闭包陈旧值；通过 `updateBlocks`
 * 把 syncCollapsedTypingStyle 的副作用委托回主组件的统一 state 流。
 */
import { useCallback, useMemo, useRef, useState } from 'react';

import {
  getInputLayoutTextStyleAtSelection,
  getLinkAtSelection,
  getTextStyleAtSelection,
} from "../core/text/text-runs";

import { useRteWidgetRegistry } from '../core/context/RteHostContext';
import type {
  EditorBlock,
  EditorTextBlock,
  EditorTextSelectionRange,
  EditorTextStyle,
} from '../edit/types';

type AnyEditorBlock = EditorBlock<unknown>;

interface UseEditorTextSelectionOptions {
  /**
   * 当前选中的文本块（由主组件基于 selectedBlockId + blocks 派生）。
   * null 时所有 selectedXxx 派生值都为 null。
   */
  selectedTextBlock: EditorTextBlock | null;
  /**
   * 同步取最新 blocks。getCurrentTextBlock 用它从最新 blocks 数组里查找，
   * 避免闭包 stale。
   */
  getBlocks: () => AnyEditorBlock[];
  /**
   * 主组件统一的 blocks 更新入口。syncCollapsedTypingStyle 通过它把
   * collapsed 选区上的 inline style 同步成 block.data.style。
   *
   * `skipHistory: true` 跳过 history 入栈 —— syncCollapsedTypingStyle 是
   * 光标落点派生的瞬态 typing-style 同步，不是用户内容编辑，绝不能单独进
   * undo 栈（否则 rollback 的 setValue/setSelection 触发的 onChangeSelection
   * 会经此路径产生幽灵 commit，清空 future、污染 past）。
   */
  updateBlocks: (
    updater: (currentBlocks: AnyEditorBlock[]) => AnyEditorBlock[],
    options?: { skipHistory?: boolean },
  ) => void;
  /**
   * 初始 focusRequestKey。主组件在 wysiwyg 自动 focus 首块时传 1，
   * 否则 0。后续每次聚焦/选区切换通过 setFocusRequestKey 自增。
   */
  initialFocusRequestKey?: number;
}

export function useEditorTextSelection({
  selectedTextBlock,
  getBlocks,
  updateBlocks,
  initialFocusRequestKey = 0,
}: UseEditorTextSelectionOptions) {
  const widgetRegistry = useRteWidgetRegistry();
  const [textSelections, setTextSelections] = useState<
    Record<string, EditorTextSelectionRange>
  >({});
  const [inputTextStyles, setInputTextStyles] = useState<
    Record<string, EditorTextStyle>
  >({});
  const [focusRequestKey, setFocusRequestKey] = useState(
    initialFocusRequestKey,
  );

  /**
   * 与 textSelections 镜像的 ref。事件同步流程（handleChangeBlockText 等）
   * 需要在 setState 异步生效前就读到最新选区，所以维护 ref。
   */
  const textSelectionsRef = useRef<Record<string, EditorTextSelectionRange>>(
    {},
  );

  // ---------------------------------------------------------------------------
  // 派生值
  // ---------------------------------------------------------------------------
  const selectedTextSelection = useMemo<EditorTextSelectionRange | null>(() => {
    if (!selectedTextBlock) {
      return null;
    }

    return (
      textSelections[selectedTextBlock.id] ?? {
        end: selectedTextBlock.data.text.length,
        start: selectedTextBlock.data.text.length,
      }
    );
  }, [selectedTextBlock, textSelections]);
  const selectedTextStyle = useMemo(() => {
    if (!selectedTextBlock || !selectedTextSelection) {
      return null;
    }

    if (selectedTextSelection.start === selectedTextSelection.end) {
      return selectedTextBlock.data.style;
    }

    const inlineStyle = getTextStyleAtSelection(
      selectedTextBlock.data.runs,
      selectedTextSelection,
      selectedTextBlock.data.style,
    );

    return {
      ...inlineStyle,
      align: selectedTextBlock.data.style.align,
    };
  }, [selectedTextBlock, selectedTextSelection]);
  const selectedTextLink = useMemo(() => {
    if (!selectedTextBlock || !selectedTextSelection) {
      return null;
    }

    return getLinkAtSelection(
      selectedTextBlock.data.runs,
      selectedTextSelection,
    );
  }, [selectedTextBlock, selectedTextSelection]);
  const isSelectedTextRangeCollapsed =
    selectedTextSelection == null ||
    selectedTextSelection.start === selectedTextSelection.end;
  const hasSelectedTextRange = Boolean(
    selectedTextBlock && selectedTextSelection && !isSelectedTextRangeCollapsed,
  );

  // ---------------------------------------------------------------------------
  // per-block 读写
  // ---------------------------------------------------------------------------
  const setBlockTextSelection = useCallback(
    (blockId: string, selection: EditorTextSelectionRange) => {
      const currentSelection = textSelectionsRef.current[blockId];

      if (
        currentSelection?.start === selection.start &&
        currentSelection?.end === selection.end
      ) {
        return;
      }

      textSelectionsRef.current = {
        ...textSelectionsRef.current,
        [blockId]: selection,
      };

      setTextSelections(currentSelections => {
        const existingSelection = currentSelections[blockId];

        if (
          existingSelection?.start === selection.start &&
          existingSelection?.end === selection.end
        ) {
          return currentSelections;
        }

        return {
          ...currentSelections,
          [blockId]: selection,
        };
      });
    },
    [],
  );
  const getBlockTextSelection = useCallback(
    (block: EditorTextBlock) =>
      textSelectionsRef.current[block.id] ??
      textSelections[block.id] ?? {
        end: block.data.text.length,
        start: block.data.text.length,
      },
    [textSelections],
  );
  const getRenderedBlockTextSelection = useCallback(
    (block: EditorTextBlock) =>
      textSelections[block.id] ?? {
        end: block.data.text.length,
        start: block.data.text.length,
      },
    [textSelections],
  );
  const buildBlockInputTextStyle = useCallback(
    (block: EditorTextBlock, selection: EditorTextSelectionRange) => {
      // 若 block 是 heading(段级 paragraph style),inline style prop 必须带
      // heading 字号/行高/加粗, 否则 caret-at-0 之类 fallback 到 block.data.style
      // (默认段落 14 body) 会落到 RN style prop 上, 覆盖 native textStorage
      // 已 attach 的 heading paragraphStyle, 让用户看到"关抽屉字号变回 body"。
      // 典型触发链: 关抽屉 → restoreSelectedTextSelection caret-at-0
      //  → buildBlockInputTextStyle → getInputLayoutTextStyleAtSelection
      //  → before=空 → return baseStyle = block.data.style (14 body).
      const fallbackStyle =
        widgetRegistry
          .getByKey('text')
          ?.textBlocks?.native?.inputStyle(block.data) ?? block.data.style;

      const inputLayoutResult = getInputLayoutTextStyleAtSelection(
        block.data.runs,
        selection,
        fallbackStyle,
      );

      const result = {
        ...inputLayoutResult,
        align: block.data.style.align,
        // color 由 InlineColor native attribute 管理（textStorage 上
        // NSForegroundColorAttributeName），不应作为段落 baseline 漂到
        // native input 的 color prop。getInputLayoutTextStyleAtSelection 在
        // caret 落在 inline color 区时会返回 caret 前一格 run 的 color
        // (例如红色), 这会触发 native `updateProps` 检测 color prop 变化 →
        // setConfig 重写 defaultTypingAttributes.fg → 下一次 dirty range
        // reset 用污染的 default 涂满全段，整体变红（与 onChangeHtml 同样问题）。
        // 段落 baseline color 始终沿用 block.data.style.color，inline color 只
        // 存在 runs[].style.color 与 native textStorage attribute 中。
        color: block.data.style.color,
      };

      return result;
    },
    [widgetRegistry],
  );
  const setBlockInputTextStyle = useCallback(
    (blockId: string, style: EditorTextStyle) => {
      setInputTextStyles(currentStyles => {
        if (isSameTextStyle(currentStyles[blockId], style)) {
          return currentStyles;
        }

        return {
          ...currentStyles,
          [blockId]: style,
        };
      });
    },
    [],
  );
  const getBlockInputTextStyle = useCallback(
    (block: EditorTextBlock) =>
      inputTextStyles[block.id] ??
      buildBlockInputTextStyle(block, getRenderedBlockTextSelection(block)),
    [buildBlockInputTextStyle, getRenderedBlockTextSelection, inputTextStyles],
  );
  const getCurrentTextBlock = useCallback(
    (blockId: string) => {
      const block = getBlocks().find(
        currentBlock =>
          currentBlock.id === blockId && currentBlock.widgetKey === 'text',
      );

      return block?.widgetKey === 'text' ? (block as EditorTextBlock) : null;
    },
    [getBlocks],
  );

  // ---------------------------------------------------------------------------
  // sync: collapsed 选区的 inline style 回写到 block.data.style（typing style）
  // ---------------------------------------------------------------------------
  const syncCollapsedTypingStyle = useCallback(
    (blockId: string, selection: EditorTextSelectionRange) => {
      if (selection.start !== selection.end) {
        return;
      }

      updateBlocks(
        currentBlocks =>
          currentBlocks.map(block => {
            if (block.id !== blockId || block.widgetKey !== 'text') {
              return block;
            }

            const textBlock = block as EditorTextBlock;
            const nextTypingStyle = {
              ...getTextStyleAtSelection(
                textBlock.data.runs,
                selection,
                textBlock.data.style,
              ),
              align: textBlock.data.style.align,
              // 段落 baseline color 始终沿用 block.data.style.color，绝不被 caret
              // 落点的 inline color 拉走 —— 与 buildBlockInputTextStyle /
              // handleChangeBlockTextHtml 同一原则。
              //
              // 否则：选区改色后 caret 折叠落在该 inline 着色 run 上（如选中
              // "12" 改红后 caret 落到区间末尾），getTextStyleAtSelection 会取
              // caret 前一格 run 的 inline color，把它同步进 block.data.style.color。
              // 随后 buildBlockInputTextStyle 把这个被污染的 color 当段落 baseline
              // 传给 native 的 color prop → native updateProps 检测 color 变化 →
              // setConfig 重写 defaultTypingAttributes.fg → 下一次 dirty range
              // reset 用被污染的 default 涂满全段（"只改部分内容却整行变色"bug）。
              // inline color 只应存在于 runs[].style.color 与 native textStorage
              // 的 NSForegroundColorAttributeName / PearInlineColor attribute 中。
              color: textBlock.data.style.color,
            };

            if (
              textBlock.data.style.align === nextTypingStyle.align &&
              textBlock.data.style.bold === nextTypingStyle.bold &&
              textBlock.data.style.color === nextTypingStyle.color &&
              textBlock.data.style.fontFamily === nextTypingStyle.fontFamily &&
              textBlock.data.style.fontSize === nextTypingStyle.fontSize &&
              textBlock.data.style.italic === nextTypingStyle.italic &&
              textBlock.data.style.lineHeight === nextTypingStyle.lineHeight &&
              textBlock.data.style.size === nextTypingStyle.size &&
              textBlock.data.style.strikethrough ===
                nextTypingStyle.strikethrough &&
              textBlock.data.style.underline === nextTypingStyle.underline
            ) {
              return block;
            }

            return {
              ...textBlock,
              data: { ...textBlock.data, style: nextTypingStyle },
            };
          }),
        // 光标派生的瞬态 typing-style 同步，绝不入 undo 栈：否则 rollback
        // 的 setValue/setSelection 触发的 onChangeSelection 会经此产生幽灵
        // commit（清空 future → redo 消失、污染 past → 二次 undo 卡死）。
        { skipHistory: true },
      );
    },
    [updateBlocks],
  );

  // ---------------------------------------------------------------------------
  // focus 请求通道：主组件通过 setFocusRequestKey(value => value + 1) 自增触发
  // ---------------------------------------------------------------------------

  return {
    // state
    focusRequestKey,
    inputTextStyles,
    textSelections,

    // derived
    hasSelectedTextRange,
    isSelectedTextRangeCollapsed,
    selectedTextLink,
    selectedTextSelection,
    selectedTextStyle,

    // per-block read/write
    buildBlockInputTextStyle,
    getBlockInputTextStyle,
    getBlockTextSelection,
    getCurrentTextBlock,
    getRenderedBlockTextSelection,
    setBlockInputTextStyle,
    setBlockTextSelection,

    // focus request key
    setFocusRequestKey,

    // sync
    syncCollapsedTypingStyle,
  };
}

/**
 * 判断两个 text style 是否"等价"（与历史实现一致的字段子集比较）。
 *
 * 用作 setInputTextStyles / setBlockTextSelection 等状态更新的短路判定，
 * 避免无差异时触发不必要的 re-render。
 */
function isSameTextStyle(
  left: EditorTextStyle | undefined,
  right: EditorTextStyle,
) {
  return (
    left?.align === right.align &&
    left?.bold === right.bold &&
    left?.color === right.color &&
    left?.fontFamily === right.fontFamily &&
    left?.fontSize === right.fontSize &&
    left?.italic === right.italic &&
    left?.lineHeight === right.lineHeight &&
    left?.size === right.size &&
    left?.strikethrough === right.strikethrough &&
    left?.underline === right.underline
  );
}
