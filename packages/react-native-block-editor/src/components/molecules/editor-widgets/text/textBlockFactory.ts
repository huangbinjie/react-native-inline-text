/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node construction with explicit node state.
 */
/**
 * 通用文本块工厂 createTextBlock。
 *
 * 这些函数都是纯 pure factory：接收预设参数 + 可选 source node,
 * 返回带 fresh id 的 EditorBlock。无副作用、无 React 依赖，方便单测。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../editor/core/text/constants";
import {
  createEditorBlockId,
  createTextRunsFromText,
  getPlainTextFromRuns,
  normalizeTextRuns,
} from "../../editor/core/text/text-runs";

import type { RichTextNode } from '../../editor/types';
import type {
  EditorTextBlock,
  EditorTextHeadingTag,
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextStyle,
} from './types';

export function createTextBlock(
  text = 'Tap into this paragraph and use the toolbar to restyle it.',
  style: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
  options: {
    blockQuote?: boolean;
    dirty?: boolean;
    heading?: EditorTextHeadingTag | null;
    link?: EditorTextLinkDraft | null;
    listLevel?: number;
    listHost?: boolean;
    listType?: 'bullet' | 'number' | null;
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
      blockQuote: options.blockQuote,
      heading: options.heading ?? null,
      link: options.link,
      listLevel: options.listLevel,
      listHost: options.listHost,
      listType: options.listType ?? null,
      runs,
      sourceNode: options.sourceNode,
      style: { ...style },
      text: getPlainTextFromRuns(runs) || text,
    },
  };
}
