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
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';
  letterSpacing?: number;
  superscript?: boolean;
  subscript?: boolean;
}

export interface TextDefaults extends InlineStyle {
  lineHeight?: number;
  textAlign?: 'auto' | 'left' | 'center' | 'right' | 'justify';
}

export type InlineStylePatch = {
  [Key in keyof InlineStyle]?: InlineStyle[Key] | null;
};

export interface StyledText {
  text: string;
  styles: readonly { range: TextRange; style: InlineStyle }[];
  annotations?: readonly TextAnnotation[];
}

export interface TextAnnotation {
  id: string;
  kind: 'link' | 'atomic' | 'identity';
  range: TextRange;
}

export interface TextLinkPress {
  id: string;
  range: TextRange;
}

export interface TextKeyboardAction {
  key: 'Enter' | 'Backspace' | 'Tab';
  shiftKey: boolean;
  selection: TextRange;
}

export interface TextHtmlPaste {
  html: string;
  selection: TextRange;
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
  defaultStyle?: TextDefaults;
  /** Text selection tint. Also colors the insertion caret on iOS and Android API 29+. */
  selectionColor?: ColorValue;
  autoFocus?: boolean;
  editable?: boolean;
  singleLine?: boolean;
  placeholder?: string;
  placeholderTextColor?: ColorValue;
  scrollEnabled?: boolean;
  spellCheck?: boolean;
  onFocus?(): void;
  onBlur?(): void;
  onKeyboardAction?(action: TextKeyboardAction): void;
  onPasteHtml?(paste: TextHtmlPaste): void;
  onLinkPress?(link: TextLinkPress): void;
  onChange?(change: TextChange): void;
  onContentReplace?(replacement: TextContentReplacement): void;
  onSelectionStateChange?(state: TextSelectionState): void;
}

export interface RichTextInputHandle {
  focus(): void;
  blur(): void;
  setSelection(selection: TextRange): void;
  setCaretFromPoint(x: number, y: number): void;
  applyStyle(patch: InlineStylePatch, selection?: TextRange): void;
  replaceContent(content: StyledText, selection: TextRange): void;
  flushEdits(): Promise<void>;
}

export interface RichTextProps extends ViewProps {
  content: StyledText;
  defaultStyle?: TextDefaults;
  numberOfLines?: number;
  onLinkPress?(link: TextLinkPress): void;
}
