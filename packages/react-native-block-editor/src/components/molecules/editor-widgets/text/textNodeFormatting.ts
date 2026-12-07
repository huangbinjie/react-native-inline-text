/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node clear-formatting and restricted-input indentation policies.
 */
import { clamp } from 'es-toolkit';

import type { EditableRegionController } from '../../editor/core/runtime/controllers';
import { clearTextFormattingFromSourceNode } from '../../editor/core/text/clearFormattingSource';
import { DEFAULT_EDITOR_TEXT_STYLE } from '../../editor/core/text/constants';
import {
  applyStyleToTextRuns,
  removeLinkFromTextRuns,
} from '../../editor/core/text/text-runs';
import type {
  EditorTextSelectionRange,
  EditorTextStyle,
} from '../../editor/edit/types';
import { applyHeadingToSourceNode } from './headingSource';
import type { EditorTextBlockData } from './types';

export function clearTextNodeFormatting(
  data: EditorTextBlockData,
  selection: EditorTextSelectionRange | null,
): EditorTextBlockData {
  const isCollapsed = !selection || selection.start === selection.end;
  const targetRange = isCollapsed
    ? { end: data.text.length, start: 0 }
    : selection;

  if (!isCollapsed && targetRange.start === targetRange.end) return data;

  const clearedBlockStyle: EditorTextStyle = {
    ...DEFAULT_EDITOR_TEXT_STYLE,
    align: data.style.align,
  };

  const nextRuns = applyStyleToTextRuns(
    data.runs,
    targetRange,
    style =>
      isCollapsed
        ? {
            ...clearedBlockStyle,
          }
        : {
            ...style,
            bold: false,
            italic: false,
            underline: false,
            strikethrough: false,
            subscript: false,
            superscript: false,
            color: undefined,
            fontSize: data.style.fontSize,
            fontFamily: data.style.fontFamily,
            lineHeight: data.style.lineHeight,
            size: data.style.size,
          },
    false,
  );
  const unlinkedRuns = removeLinkFromTextRuns(nextRuns, targetRange);
  const nextData = (() => {
    if (isCollapsed) {
      const clearedSourceNode = clearTextFormattingFromSourceNode(
        data.sourceNode,
      );
      return {
        ...data,
        appliedInlineStyle: undefined,
        runs: unlinkedRuns,
        heading: null,
        sourceNode:
          data.heading != null
            ? (applyHeadingToSourceNode(
                clearedSourceNode,
                null,
              ) as EditorTextBlockData['sourceNode'])
            : clearedSourceNode,
        style: clearedBlockStyle,
      };
    }
    // 全文选区清除 Body 时也清掉旧段落 BIUS / color baseline。range 继续
    // 保留当前段落字号 / 字体 / heading，collapsed 才把整行转换为默认 Body。
    if (
      data.heading == null &&
      targetRange.start <= 0 &&
      targetRange.end >= data.text.length
    ) {
      return {
        ...data,
        appliedInlineStyle: undefined,
        runs: unlinkedRuns,
        style: {
          ...data.style,
          bold: false,
          color: undefined,
          italic: false,
          strikethrough: false,
          subscript: false,
          superscript: false,
          underline: false,
        },
      };
    }
    return { ...data, appliedInlineStyle: undefined, runs: unlinkedRuns };
  })();
  return nextData;
}

export function indentTextInput(
  controller: EditableRegionController,
  delta: 1 | -1,
) {
  const data = controller.getData() as EditorTextBlockData;
  const currentLevel = data.sourceNode?.indent ?? 0;
  const nextLevel = clamp(currentLevel + delta, 0, 8);
  if (nextLevel === currentLevel) return;

  controller.persist({
    ...data,
    sourceNode: { ...data.sourceNode, indent: nextLevel },
  });
}
