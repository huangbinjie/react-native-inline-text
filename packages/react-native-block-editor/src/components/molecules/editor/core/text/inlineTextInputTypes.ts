/**
 * @author 黄斌杰
 * @date 2026-12-03
 * @description the editor's editable text surface contract.
 */
import type { ColorValue } from 'react-native';
import type {
  RichTextInputHandle,
  TextDefaults,
  TextLinkPress,
} from 'react-native-inline-text';

import type {
  EditorTextRun,
  EditorTextSelectionRange,
  EditorTextStyle,
} from './types';

interface EditorTextElementStyle extends Pick<
  TextDefaults,
  'fontSize' | 'bold'
> {
  color?: ColorValue;
  textDecorationLine?: 'underline' | 'none';
}

export type EditorTextElementStyles = Partial<
  Record<string, EditorTextElementStyle>
>;

export interface EditorInputDocument {
  runs: readonly EditorTextRun[];
  text: string;
  style: EditorTextStyle;
}

/** Runs and document selection after applying a native edit. */
export interface InlineTextDocumentChange {
  runs: EditorTextRun[];
  selection: EditorTextSelectionRange;
  text: string;
}

/** Opaque native link identity resolved against the editor's stored runs. */
export interface EditorTextLinkPress extends TextLinkPress {
  url: string;
}

export interface TextFormatState {
  isActive: boolean;
  isConflicting: boolean;
  isBlocking: boolean;
}

/** Formatting state for the editor toolbar after applying document context. */
export type EditorTextFormatState = Record<
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeThrough'
  | 'subscript'
  | 'superscript'
  | 'link',
  TextFormatState
> & { alignment: string; tag?: string };

/** Commands exposed by the App's HTML and toolbar adapter. */
export interface EditorTextInputHandle extends Pick<
  RichTextInputHandle,
  'focus' | 'blur' | 'setSelection' | 'setCaretFromPoint' | 'flushEdits'
> {
  replaceDocument(
    document: EditorInputDocument,
    selection?: EditorTextSelectionRange,
  ): void;
  toggleBold(): void;
  toggleItalic(): void;
  toggleUnderline(): void;
  toggleStrikeThrough(): void;
  toggleSuperscript(): void;
  toggleSubscript(): void;
  setTypingColor(color: string): void;
  setTextAlignment(alignment: NonNullable<TextDefaults['textAlign']>): void;
}
