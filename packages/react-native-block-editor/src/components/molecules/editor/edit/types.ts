/**
 * edit/types — 编辑器通用 block 类型。
 *
 * 文本块专属类型（EditorTextRun、EditorTextStyle 等）的 source-of-truth
 * 在 `core/text/types.ts`，此处 re-export 以保持兼容。
 */
import type { AppliedInlineStylePatch } from "../core/text/text-runs";
import type {
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextStyle,
} from "../core/text/types";

import type { RichTextNode } from '../types';

/**
 * Editor state 中保存的通用 document block。
 *
 * `widgetKey` 是 Editor registry 的内部 key，`data` 完全由对应 Widget 定义。
 * bodyJson 的 wire `type` 不进入这个核心类型，具体映射由 WidgetDefinition 负责。
 */
export interface EditorBlock<TData = unknown> {
  id: string;
  widgetKey: string;
  data: TData;
  dirty?: boolean;
}

/** block 的布局信息，由 onLayout 事件更新。 */
export type EditorBlockLayout = {
  height: number;
  y: number;
};

/** 非文本块最小可见高度（px）：确保光标、选中遮罩和点击区域对 divider 等薄块可见 */
export const EDITOR_BLOCK_MIN_HEIGHT = 24;

// Re-export text types from core/text/types.ts
export type {
  EditorTextAlign,
  EditorTextSize,
  EditorTextFontFamily,
  EditorTextStyle,
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextSelectionRange,
} from "../core/text/types";

interface EditorWidgetDataBase {
  sourceNode?: RichTextNode;
}

export interface EditorTextBlockData extends EditorWidgetDataBase {
  /**
   * 由 Format 抽屉触发过的"整段统一 inline style"快照。
   *
   * Format 抽屉与 toolbar 的 collapsed B/I/U/S 操作只写本次修改的字段。
   * 未操作字段保持 undefined，工具栏从 runs 的实际格式推导状态；
   * 显式 false 表示用户已取消该整段样式，不能用它兜底其他字段。
   *
   * 选区内 inline 操作与 native typing 不创建整段标记。
   *
   * 序列化: `buildEnrichedHtmlFromTextBlock` 不读它 (内部只读 runs[].style)。
   * 反序列化: 不读旧数据，初始 undefined（视为未应用）。
   */
  appliedInlineStyle?: AppliedInlineStylePatch;

  link?: EditorTextLinkDraft | null;
  runs: EditorTextRun[];
  text: string;
  style: EditorTextStyle;
}

export type EditorTextBlock = EditorBlock<EditorTextBlockData> & {
  widgetKey: 'text';
};
