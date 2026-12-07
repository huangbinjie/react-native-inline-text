/**
 * text/types — 文本块专属类型。
 *
 * 所有与文本编辑密切相关的类型定义集中在此，
 * 通用 EditorBlock<TData> 协议留在 `edit/types.ts`；本文件只定义文本 Widget data。
 */
import type { RichTextNode } from "../../types";

export type EditorTextAlign = 'left' | 'center' | 'right';

export type EditorTextSize = 'sm' | 'md' | 'lg';

/** Built-in aliases or real Web font-family names retained through JSON saves. */
export type EditorTextFontFamily = 'system' | 'serif' | 'mono' | (string & {});

export interface EditorTextStyle {
  align: EditorTextAlign;
  backgroundColor?: string;
  bold: boolean;
  color?: string;
  fontFamily: EditorTextFontFamily;
  fontSize?: number;
  fontWeight?: import('react-native-inline-text').InlineStyle['fontWeight'];
  italic: boolean;
  letterSpacing?: number;
  lineHeight?: number;
  size: EditorTextSize;
  subscript?: boolean;
  superscript?: boolean;
  strikethrough: boolean;
  underline: boolean;
}

export interface EditorTextLinkDraft {
  /** Editor-local identity, independent from URL and persisted node IDs. */
  key?: string;
  text: string;
  url: string;
  /** Wire metadata retained when another block is edited and saved. */
  sourceNode?: RichTextNode;
}

/**
 * Atomic inline token — 可整颗删除、不可逐字编辑的变量占位符。
 *
 * 用于 Waitlist email 模板中的 `{{firstName}}`、`{{purchaseLink}}`、`{{expiresAt}}` 等变量。
 * 在编辑器中渲染为不可编辑的 UI 组件，但可以被复制、选中。
 *
 * `tokenKey` 是变量标识符（如 'first_name'），用于序列化为 HTML `<span data-waitlist-email-variable="first_name">`。
 * `text` 字段仍保留显示文案（如 '[First name]'），但不会被用户直接编辑。
 */
export interface EditorTextRun {
  /** Opaque inline wrappers retained across native HTML and history. */
  inlineContainers?: readonly {
    key: string;
    sourceNode: RichTextNode;
    anchorIds?: readonly string[];
  }[];
  /** Explicit default black is content; unmarked default black inherits presentation defaults. */
  colorExplicit?: boolean;
  link?: EditorTextLinkDraft | null;
  /** Atomic token key — 若存在则此 run 不可逐字编辑或部分删除。 */
  protectedToken?: string | null;
  style: EditorTextStyle;
  text: string;
}

export interface EditorTextSelectionRange {
  end: number;
  start: number;
}
