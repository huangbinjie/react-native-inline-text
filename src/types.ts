import type { ColorValue, ViewProps } from 'react-native';

export interface TextRange {
  start: number;
  end: number;
}

export interface InlineStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  color?: string;
  backgroundColor?: string;
  fontSize?: number;
}

export type InlineStylePatch = {
  [Key in keyof InlineStyle]?: InlineStyle[Key] | null;
};

export interface StyledText {
  text: string;
  styles: readonly { range: TextRange; style: InlineStyle }[];
}

export type TextEdit =
  | { kind: 'replace'; range: TextRange; inserted: StyledText }
  | { kind: 'style'; range: TextRange; patch: InlineStylePatch };

export interface TextChange {
  edit: TextEdit;
  selection: TextRange;
}

export interface TextContentReplacement {
  content: StyledText;
  selection: TextRange;
}

type StyleValue<T> =
  | { kind: 'uniform'; value: T | null }
  | { kind: 'mixed' };

export interface TextSelectionState {
  selection: TextRange;
  styles: { [Key in keyof InlineStyle]-?: StyleValue<NonNullable<InlineStyle[Key]>> };
}

export interface RichTextInputProps extends ViewProps {
  initialContent?: StyledText;
  defaultStyle?: InlineStyle;
  /** iOS tint for the insertion caret and text selection. */
  selectionColor?: ColorValue;
  onChange?(change: TextChange): void;
  onContentReplace?(replacement: TextContentReplacement): void;
  onSelectionStateChange?(state: TextSelectionState): void;
}

export interface RichTextInputHandle {
  focus(): void;
  blur(): void;
  setSelection(selection: TextRange): void;
  applyStyle(patch: InlineStylePatch, selection?: TextRange): void;
  replaceContent(content: StyledText, selection: TextRange): void;
}

export interface RichTextProps extends ViewProps {
  content: StyledText;
  defaultStyle?: InlineStyle;
}
