# React Native Inline Text

A proposed native React Native input and read-only renderer for multiline text with inline styles. The first implementation targets iOS. The API is designed for an Android implementation with the same editing semantics.

## Data ownership

The host app owns its document format, node identity, metadata, and undo history. The input owns the live text buffer, typing styles, selection, and input-method composition. `StyledText` is a projection of one text region into the component, suitable for rendering or initializing the input.

A host adapter projects a document region into `StyledText`, applies native edits to the host model, and projects it again for external changes such as undo. The adapter can use the changed range to retain IDs and metadata around an edit. Clipboard formats and HTML conversion belong at the boundary.

## Proposed public API

```ts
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

type StyleValue<T> =
  | { kind: 'uniform'; value: T | null }
  | { kind: 'mixed' };

export interface TextSelectionState {
  selection: TextRange;
  styles: { [Key in keyof InlineStyle]-?: StyleValue<NonNullable<InlineStyle[Key]>> };
}

export interface RichTextInputProps {
  initialContent?: StyledText;
  defaultStyle?: InlineStyle;
  onChange?(change: TextChange): void;
  onSelectionStateChange?(state: TextSelectionState): void;
}

export interface RichTextInputHandle {
  focus(): void;
  blur(): void;
  setSelection(selection: TextRange): void;
  applyStyle(patch: InlineStylePatch, selection?: TextRange): void;
  replaceContent(content: StyledText, selection: TextRange): void;
}

export interface RichTextProps {
  content: StyledText;
  defaultStyle?: InlineStyle;
}
```

### Editing semantics

- Ranges are half-open UTF-16 offsets. The string in `StyledText` holds the full text, including line breaks. Style ranges are sorted and non-overlapping. Each range can carry several styles.
- Unspecified inline styles inherit the default style. Colors use sRGB hex values in `#RRGGBB` or `#RRGGBBAA` form. Font size uses the same units as React Native's `fontSize`.
- An omitted patch field leaves that style unchanged. `null` removes the inline override and restores inheritance. `false` is an explicit override for a boolean style.
- `applyStyle` uses the current selection by default. An explicit range also becomes the current selection. A non-empty range changes the style of existing text and emits a style edit when those styles change. An empty range updates typing styles and reports selection state. The selection state carries effective values for a toolbar, including mixed styles.
- A replace edit describes the range in the previous committed text and the inserted text with its styles. The inserted style ranges are relative to the inserted string. The event's selection refers to the resulting text.
- `replaceContent` applies text and selection together for host-originated updates such as undo. It can update selection state and is silent on the content-change channel. Content change events describe edits for the host to apply to its document.
- The native input keeps temporary IME composition in its live buffer. Text change events describe committed edits. The read-only renderer takes the same `StyledText` projection.

## Platform mapping

| Behavior | iOS first | Android implementation path |
| --- | --- | --- |
| Text and inline styles | `UITextView`, `NSTextStorage`, and attributed text | `EditText`, `Editable`, and character spans. `TextView` for read-only rendering |
| Selection and typing styles | UIKit selection and `typingAttributes` | Android selection and pending styles applied to the inserted range |
| Edit ranges and composition | Text storage edits and UIKit marked text | `TextWatcher`, `InputConnection`, and composing spans |

The typed JavaScript API wraps a private Fabric component spec. Compound commands can carry an encoded payload through the native bridge while callers use typed objects.

The first device checks should cover mixed font sizes, semi-transparent backgrounds across line wraps, formatting at a caret and across a selection, deleting all text and continuing to type, and IME composition. Android uses the same behavior checks when its implementation begins.

[React Native Fabric commands](https://reactnative.dev/docs/the-new-architecture/fabric-component-native-commands) · [Android spans](https://developer.android.com/develop/ui/views/text-and-emoji/spans) · [Android InputConnection](https://developer.android.com/reference/android/view/inputmethod/InputConnection)
