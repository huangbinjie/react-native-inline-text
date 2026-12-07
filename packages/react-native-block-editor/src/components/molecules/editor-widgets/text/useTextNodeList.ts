/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls: NodeList.
 */
import { useCallback } from 'react';

import { applyHeadingStyleToRuns } from "./headingStyle";
import { getEditorTextBlockListLevel } from "./listLayout";
import type { EditorTextBlock } from "./types";
import { DEFAULT_PARAGRAPH_TEXT_STYLE } from "../../editor/constants";
import type { RichTextNode } from "../../editor/types";

import type { TextFormatSession } from './useTextFormatSession';

export function useTextNodeList(session: TextFormatSession) {
  const {
    drawerSelectionRef,
    selectedTextSelection,
    getBlocks,
    updateBlocks,
    setHasChangesTrue,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    activeEnrichedInputRef,
  } = session;

  const applyBlockListType = useCallback(
    (nextListType: 'bullet' | 'number' | null) => {
      if (!selectedTextBlock) return;
      const blockId = selectedTextBlock.id;

      const isEnteringListWithHeadingOrigin =
        nextListType != null && selectedTextBlock.data.heading != null;
      const nextRuns = isEnteringListWithHeadingOrigin
        ? applyHeadingStyleToRuns(selectedTextBlock.data.runs, null)
        : selectedTextBlock.data.runs;
      const nextStyle = isEnteringListWithHeadingOrigin
        ? {
            ...selectedTextBlock.data.style,
            bold: false,
            fontSize:
              selectedTextBlock.data.style.fontSize &&
              selectedTextBlock.data.style.fontSize >
                DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize!
                ? DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize
                : selectedTextBlock.data.style.fontSize,
            lineHeight:
              selectedTextBlock.data.style.lineHeight &&
              selectedTextBlock.data.style.lineHeight >
                DEFAULT_PARAGRAPH_TEXT_STYLE.lineHeight!
                ? DEFAULT_PARAGRAPH_TEXT_STYLE.lineHeight
                : selectedTextBlock.data.style.lineHeight,
          }
        : selectedTextBlock.data.style;
      const nextAppliedInlineStyle =
        isEnteringListWithHeadingOrigin &&
        selectedTextBlock.data.appliedInlineStyle
          ? {
              ...selectedTextBlock.data.appliedInlineStyle,
              bold: false,
            }
          : selectedTextBlock.data.appliedInlineStyle;
      const isChangingListType =
        nextListType != null &&
        selectedTextBlock.data.listType != null &&
        nextListType !== selectedTextBlock.data.listType;
      /**
       * 计算切换后的 listLevel：退出列表 → undefined；选中块从 heading 进入
       * 列表 → 0；已在列表 → 保持现层级；其余新进入 → 0。
       */
      const resolveNextListLevel = (
        block: EditorTextBlock,
        isSelectedBlock: boolean,
      ): number | undefined => {
        if (nextListType == null) {
          return undefined;
        }
        if (isSelectedBlock && isEnteringListWithHeadingOrigin) {
          return 0;
        }
        return block.data.listType != null
          ? getEditorTextBlockListLevel(block)
          : 0;
      };
      const listBlockIds = new Set<string>([blockId]);
      if (isChangingListType && !isControllerManagedInput) {
        const blocks = getBlocks();
        const selectedIndex = blocks.findIndex(block => block.id === blockId);
        const currentListType = selectedTextBlock.data.listType;
        const currentListLevel = getEditorTextBlockListLevel(selectedTextBlock);
        let startIndex = selectedIndex;
        let endIndex = selectedIndex;

        while (
          startIndex > 0 &&
          blocks[startIndex - 1]?.widgetKey === 'text' &&
          (blocks[startIndex - 1] as EditorTextBlock).data.listType ===
            currentListType &&
          getEditorTextBlockListLevel(
            blocks[startIndex - 1] as EditorTextBlock,
          ) === currentListLevel
        ) {
          startIndex -= 1;
        }
        while (
          endIndex >= 0 &&
          endIndex < blocks.length - 1 &&
          blocks[endIndex + 1]?.widgetKey === 'text' &&
          (blocks[endIndex + 1] as EditorTextBlock).data.listType ===
            currentListType &&
          getEditorTextBlockListLevel(
            blocks[endIndex + 1] as EditorTextBlock,
          ) === currentListLevel
        ) {
          endIndex += 1;
        }

        for (let index = startIndex; index <= endIndex; index += 1) {
          const block = blocks[index];
          if (block?.widgetKey === 'text') {
            listBlockIds.add(block.id);
          }
        }
      }
      const nextListLevel = resolveNextListLevel(selectedTextBlock, true);
      let nextSourceNode = selectedTextBlock.data.sourceNode;
      if (nextListType != null) {
        nextSourceNode = {
          ...(selectedTextBlock.data.sourceNode ?? {}),
          indent: nextListLevel,
        };
        if (isEnteringListWithHeadingOrigin) {
          nextSourceNode = {
            ...nextSourceNode,
            tag: undefined,
            type: 'extended-listitem',
          };
        }
      } else if (
        selectedTextBlock.data.listType != null &&
        selectedTextBlock.data.sourceNode
      ) {
        // listLevel 同步到 sourceNode.indent 只是列表保存兜底；退出列表后
        // 必须清掉它，否则普通 paragraph 会继承列表缩进。
        nextSourceNode = {
          ...selectedTextBlock.data.sourceNode,
          indent: undefined,
        };
      }

      const draftNextBlock: typeof selectedTextBlock = {
        ...selectedTextBlock,
        dirty: true,
        data: {
          ...selectedTextBlock.data,
          listType: nextListType,
          listLevel: nextListLevel,
          listHost: undefined,
          heading: nextListType ? null : selectedTextBlock.data.heading,
          blockQuote: nextListType ? false : selectedTextBlock.data.blockQuote,
          appliedInlineStyle: nextAppliedInlineStyle,
          runs: nextRuns,
          style: nextStyle,
          sourceNode: nextSourceNode,
        },
      };

      setHasChangesTrue();
      if (isControllerManagedInput) {
        persistRegionData(draftNextBlock);
      } else {
        updateBlocks(currentBlocks =>
          currentBlocks.map(block => {
            if (block.widgetKey !== 'text' || !listBlockIds.has(block.id)) {
              return block;
            }

            const textBlock = block as EditorTextBlock;
            const isSelectedBlock = textBlock.id === blockId;
            const nextLevel = resolveNextListLevel(textBlock, isSelectedBlock);
            let sourceNode: RichTextNode | undefined;
            if (nextListType != null) {
              sourceNode = {
                ...(textBlock.data.sourceNode ?? {}),
                ...(isSelectedBlock && isEnteringListWithHeadingOrigin
                  ? { tag: undefined, type: 'extended-listitem' }
                  : null),
                indent: nextLevel,
              };
            } else if (textBlock.data.sourceNode) {
              sourceNode = { ...textBlock.data.sourceNode, indent: undefined };
            }

            return {
              ...textBlock,
              dirty: true,
              data: {
                ...textBlock.data,
                listType: nextListType,
                listLevel: nextLevel,
                listHost: undefined,
                heading: nextListType ? null : textBlock.data.heading,
                blockQuote: nextListType ? false : textBlock.data.blockQuote,
                sourceNode,
                ...(isSelectedBlock
                  ? {
                      appliedInlineStyle: nextAppliedInlineStyle,
                      runs: nextRuns,
                      style: nextStyle,
                    }
                  : null),
              },
            };
          }),
        );
      }

      if (isEnteringListWithHeadingOrigin) {
        const ref = activeEnrichedInputRef.current;
        if (ref) {
          ref.replaceDocument(draftNextBlock.data);
          const nextCaretPosition = Math.min(
            drawerSelectionRef.current?.end ?? selectedTextSelection?.end ?? 0,
            draftNextBlock.data.text.length + 1,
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
      getBlocks,
    ],
  );

  const handleToggleTypographyBulletList = useCallback(() => {
    if (!selectedTextBlock) {
      return;
    }
    const next = selectedTextBlock.data.listType === 'bullet' ? null : 'bullet';
    applyBlockListType(next);
  }, [applyBlockListType, selectedTextBlock]);

  const handleToggleTypographyNumberList = useCallback(() => {
    if (!selectedTextBlock) {
      return;
    }
    const next = selectedTextBlock.data.listType === 'number' ? null : 'number';
    applyBlockListType(next);
  }, [applyBlockListType, selectedTextBlock]);
  return {
    applyBlockListType,
    handleToggleTypographyBulletList,
    handleToggleTypographyNumberList,
  };
}
