/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text and list indentation, composed from editor operations.
 */
import { clamp } from 'es-toolkit';

import type { TextIndentContext } from '../../editor/core/text/textControls';
import {
  canIncreaseListIndent,
  findEmptyListHostToRemoveOnOutdent,
  getEditorTextBlockListLevel,
} from './listLayout';
import type { EditorTextBlock } from './types';

export function indentTextNode(context: TextIndentContext, delta: 1 | -1) {
  const {
    isEditingChildRegion,
    activeFocusedHandle,
    drawerSelectionRef,
    selectedTextBlock,
    getCurrentTextBlock,
    blocks,
    setHasChangesTrue,
    updateBlocks,
    activeEditingBlockId,
    selectedTextSelection,
    setBlockTextSelection,
    typographyDrawerVisible,
    colorDrawerVisible,
    linkDrawerVisible,
    blockRegistry,
    setFocusRequestKey,
  } = context;
  const MAX_INDENT_LEVEL = 8;

  if (isEditingChildRegion && activeFocusedHandle?.indent) {
    activeFocusedHandle.indent(delta);
    drawerSelectionRef.current = activeFocusedHandle.getSelection?.() ?? null;
    return;
  }

  if (!selectedTextBlock) {
    return;
  }

  const currentBlock = (getCurrentTextBlock(selectedTextBlock.id) ??
    selectedTextBlock) as EditorTextBlock;

  // 列表缩进是编辑态层级，不再复用普通段落的 NBSP/sourceNode.indent。
  // 普通段落仍沿用下面的缩进路径。
  if (currentBlock.data.listType != null) {
    const currentLevel = getEditorTextBlockListLevel(currentBlock);

    // 列表层级只受结构约束，不受内容约束：空项也允许缩进。向内缩进
    // 前要求前面存在同层级项，避免列表第一项生成没有父项的 level 1。
    if (
      delta > 0 &&
      !canIncreaseListIndent(blocks, currentBlock.id, currentLevel)
    ) {
      return;
    }

    const nextLevel = clamp(currentLevel + delta, 0, MAX_INDENT_LEVEL);

    if (nextLevel === currentLevel) {
      return;
    }

    const nextSourceNode = currentBlock.data.sourceNode
      ? { ...currentBlock.data.sourceNode, indent: nextLevel }
      : { indent: nextLevel };
    const listHostToRemove =
      delta < 0
        ? findEmptyListHostToRemoveOnOutdent(
            blocks,
            currentBlock.id,
            currentLevel,
          )
        : null;
    setHasChangesTrue();
    updateBlocks(currentBlocks =>
      currentBlocks
        .filter(block => block.id !== listHostToRemove)
        .map(block =>
          block.id === currentBlock.id && block.widgetKey === 'text'
            ? {
                ...block,
                dirty: true,
                data: {
                  ...(block as EditorTextBlock).data,
                  listLevel: nextLevel,
                  sourceNode: nextSourceNode,
                },
              }
            : block,
        ),
    );
    return;
  }

  const currentIndent = currentBlock.data.sourceNode?.indent ?? 0;
  const nextIndent = clamp(currentIndent + delta, 0, MAX_INDENT_LEVEL);

  if (nextIndent === currentIndent) {
    return;
  }

  const isEditing = activeEditingBlockId === selectedTextBlock.id;

  const nextSourceNode =
    nextIndent > 0 || currentBlock.data.sourceNode
      ? {
          ...(currentBlock.data.sourceNode ?? {}),
          indent: nextIndent,
        }
      : undefined;
  const nextBlock = {
    ...currentBlock,
    data: { ...currentBlock.data, sourceNode: nextSourceNode },
  };

  const currentSelection = drawerSelectionRef.current ??
    selectedTextSelection ?? {
      end: currentBlock.data.text.length,
      start: currentBlock.data.text.length,
    };
  setBlockTextSelection(nextBlock.id, currentSelection);

  setHasChangesTrue();
  updateBlocks(currentBlocks =>
    currentBlocks.map(block => {
      if (block.id !== nextBlock.id || block.widgetKey !== 'text') {
        return block;
      }

      const textBlock = block as EditorTextBlock;

      return {
        ...textBlock,
        dirty: true,
        data: { ...textBlock.data, sourceNode: nextSourceNode },
      };
    }),
  );

  if (isEditing) {
    drawerSelectionRef.current = currentSelection;
    blockRegistry.setFocusedId(nextBlock.id);
    if (!typographyDrawerVisible && !colorDrawerVisible && !linkDrawerVisible) {
      setFocusRequestKey(value => value + 1);
    }
  }
}
