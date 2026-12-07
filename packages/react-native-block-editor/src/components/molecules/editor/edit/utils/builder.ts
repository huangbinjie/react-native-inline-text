/**
 * 通用文本块工厂 createTextBlock。
 *
 * 这些函数都是纯 pure factory：接收预设参数 + 可选 source node,
 * 返回带 fresh id 的 EditorBlock。无副作用、无 React 依赖，方便单测。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../core/text/constants";
import {
  createEditorBlockId,
  createTextRunsFromText,
  getPlainTextFromRuns,
  normalizeTextRuns,
} from "../../core/text/text-runs";

import type { RichTextNode } from '../../types';
import type {
  EditorTextBlock,
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextStyle,
} from '../types';

export function createTextBlock(
  text = 'Tap into this paragraph and use the toolbar to restyle it.',
  style: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
  options: {
    dirty?: boolean;
    link?: EditorTextLinkDraft | null;
    runs?: EditorTextRun[];
    sourceNode?: RichTextNode;
  } = {},
): EditorTextBlock {
  const runs = normalizeTextRuns(
    options.runs ?? createTextRunsFromText(text, style, options.link),
  );

  return {
    id: createEditorBlockId('text'),
    widgetKey: 'text',
    dirty: options.dirty,
    data: {
      link: options.link,
      runs,
      sourceNode: options.sourceNode,
      style: { ...style },
      text: getPlainTextFromRuns(runs) || text,
    },
  };
}
