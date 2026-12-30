/**
 * @author 黄斌杰
 * @date 2026-12-03
 * @description Bind the editor's editable text surface to the native inline-text editor.
 */
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { TextStyle } from 'react-native';
import {
  type InlineStyle,
  RichTextInput,
  type RichTextInputHandle,
  type RichTextInputProps,
  type TextDefaults,
  type TextRange,
  type TextSelectionState,
} from 'react-native-inline-text';

import { toNativeColor } from '../../utils/colors';
import {
  applyInputEdit,
  projectInputContent,
  toDocumentChange,
} from './inlineTextInputCodec';
import type {
  EditorInputDocument,
  EditorTextElementStyles,
  EditorTextFormatState,
  EditorTextInputHandle,
  EditorTextLinkPress,
  InlineTextDocumentChange,
  TextFormatState,
} from './inlineTextInputTypes';
import { normalizeSelectionRange } from './text-runs';
import type { EditorTextRun, EditorTextStyle } from './types';

interface InlineTextInputProps extends Pick<
  RichTextInputProps,
  | 'autoFocus'
  | 'editable'
  | 'singleLine'
  | 'placeholder'
  | 'placeholderTextColor'
  | 'scrollEnabled'
  | 'spellCheck'
  | 'selectionColor'
  | 'onFocus'
  | 'onBlur'
  | 'onKeyboardAction'
  | 'onPasteHtml'
> {
  ref?: Ref<EditorTextInputHandle>;
  initialDocument: EditorInputDocument;
  tag?: string;
  sourceRuns?: readonly EditorTextRun[];
  baseTextStyle?: EditorTextStyle;
  style: TextStyle;
  htmlStyle?: EditorTextElementStyles;
  onDocumentChange?: (change: InlineTextDocumentChange) => void;
  onChangeSelection?: (selection: TextRange) => void;
  onChangeState?: (state: EditorTextFormatState) => void;
  onLinkPress?: (event: EditorTextLinkPress) => void;
  testID: string;
}

type BooleanFormat =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'subscript'
  | 'superscript';

const START: TextRange = { start: 0, end: 0 };
const INACTIVE: TextFormatState = {
  isActive: false,
  isBlocking: false,
  isConflicting: false,
};

function formatState(
  value: TextSelectionState['styles'][BooleanFormat],
): TextFormatState {
  if (value.kind === 'mixed') return { ...INACTIVE, isConflicting: true };
  return value.value ? { ...INACTIVE, isActive: true } : INACTIVE;
}

function getAlignment(value: string | undefined): TextDefaults['textAlign'] {
  switch (value) {
    case 'auto':
    case 'left':
    case 'center':
    case 'right':
    case 'justify':
      return value;
    default:
      return undefined;
  }
}

export function InlineTextInput({
  ref,
  baseTextStyle,
  initialDocument,
  tag = 'p',
  sourceRuns = initialDocument.runs,
  style,
  htmlStyle,
  onBlur,
  onFocus,
  onDocumentChange,
  onChangeSelection,
  onChangeState,
  onKeyboardAction,
  onPasteHtml,
  onLinkPress,
  ...restProps
}: InlineTextInputProps) {
  const nativeRef = useRef<RichTextInputHandle>(null);
  const [initialContent] = useState(() =>
    projectInputContent(
      initialDocument,
      htmlStyle?.a,
      baseTextStyle?.fontFamily,
    ),
  );
  const documentRef = useRef(initialDocument);
  const selectionRef = useRef<TextRange>(START);
  const reportedSelectionRef = useRef<TextRange | null>(null);
  const formatsRef = useRef<TextSelectionState | null>(null);
  const replacementsRef = useRef<EditorInputDocument[]>([]);
  const [alignment, setAlignment] = useState<TextDefaults['textAlign']>(
    initialDocument.style.align,
  );

  // Keep source nodes available for UIKit undo after their ranges disappear.
  const knownRunsByKey = useRef(new Map<string, EditorTextRun>());
  useLayoutEffect(() => {
    for (const run of sourceRuns) {
      const keys = [
        run.link?.key,
        ...(run.inlineContainers?.map(wrapper => wrapper.key) ?? []),
      ];
      for (const key of keys) if (key) knownRunsByKey.current.set(key, run);
    }
  }, [sourceRuns]);

  const {
    color,
    fontFamily,
    fontSize,
    fontWeight,
    fontStyle,
    letterSpacing,
    lineHeight,
    textAlign,
    textDecorationLine,
    ...viewStyle
  } = style;
  const tagStyle = htmlStyle?.[tag];
  const nativeFontWeight = String(fontWeight ?? '');
  const explicitWeight = /^(?:[1-9]00|normal|bold)$/.test(nativeFontWeight)
    ? (nativeFontWeight as InlineStyle['fontWeight'])
    : undefined;
  const defaultStyle: TextDefaults = {
    color: toNativeColor(color),
    fontFamily,
    fontSize: fontSize ?? tagStyle?.fontSize,
    fontWeight:
      explicitWeight === 'bold' || explicitWeight === '700'
        ? undefined
        : explicitWeight,
    bold: explicitWeight === 'bold' || explicitWeight === '700',
    italic: fontStyle === 'italic',
    underline: textDecorationLine?.includes('underline'),
    strikethrough: textDecorationLine?.includes('line-through'),
    superscript: !initialDocument.text
      ? initialDocument.style.superscript
      : undefined,
    subscript: !initialDocument.text
      ? initialDocument.style.subscript
      : undefined,
    letterSpacing,
    lineHeight,
    textAlign: alignment ?? getAlignment(textAlign),
  };

  const reportSelection = (selection: TextRange) => {
    selectionRef.current = selection;
    const previous = reportedSelectionRef.current;
    if (previous?.start === selection.start && previous.end === selection.end)
      return;
    reportedSelectionRef.current = selection;
    onChangeSelection?.(selection);
  };
  const currentCommandDocument = () =>
    replacementsRef.current.at(-1) ?? documentRef.current;

  const toggle = (key: BooleanFormat) => {
    const state = formatsRef.current?.styles[key];
    const value = state?.kind === 'uniform' && state.value === true;
    const patch: import('react-native-inline-text').InlineStylePatch = {
      [key]: !value,
    };
    if (key === 'bold') patch.fontWeight = null;
    if (!value && key === 'subscript') patch.superscript = false;
    if (!value && key === 'superscript') patch.subscript = false;
    nativeRef.current?.applyStyle(patch);
  };

  useImperativeHandle(ref, () => ({
    focus: () => nativeRef.current?.focus(),
    blur: () => nativeRef.current?.blur(),
    async flushEdits() {
      await nativeRef.current?.flushEdits();
    },
    replaceDocument(document, selection) {
      const input = nativeRef.current;
      if (!input) return;
      const end = document.text.length;
      const range = normalizeSelectionRange(
        selection ?? { start: end, end },
        end,
      );
      replacementsRef.current.push(document);
      selectionRef.current = range;
      input.replaceContent(
        projectInputContent(document, htmlStyle?.a, baseTextStyle?.fontFamily),
        range,
      );
    },
    setSelection(range) {
      const selection = normalizeSelectionRange(
        range,
        currentCommandDocument().text.length,
      );
      selectionRef.current = selection;
      nativeRef.current?.setSelection(selection);
    },
    setCaretFromPoint: (x, y) => nativeRef.current?.setCaretFromPoint(x, y),
    toggleBold: () => toggle('bold'),
    toggleItalic: () => toggle('italic'),
    toggleStrikeThrough: () => toggle('strikethrough'),
    toggleUnderline: () => toggle('underline'),
    toggleSuperscript: () => toggle('superscript'),
    toggleSubscript: () => toggle('subscript'),
    setTypingColor(color) {
      const caret = selectionRef.current.end;
      nativeRef.current?.applyStyle(
        { color: toNativeColor(color) ?? null },
        { start: caret, end: caret },
      );
    },
    setTextAlignment(alignment) {
      setAlignment(alignment);
    },
  }));

  return (
    <RichTextInput
      {...restProps}
      ref={nativeRef}
      initialContent={initialContent}
      defaultStyle={defaultStyle}
      style={viewStyle}
      onBlur={onBlur}
      onFocus={() => {
        reportedSelectionRef.current = null;
        onFocus?.();
      }}
      onChange={({ edit, selection }) => {
        // An acknowledged replacement establishes a new editing buffer.
        if (replacementsRef.current.length) return;
        const document = applyInputEdit(
          documentRef.current,
          edit,
          Array.from(knownRunsByKey.current.values()),
          htmlStyle?.a,
          baseTextStyle,
        );
        documentRef.current = document;
        selectionRef.current = selection;
        onDocumentChange?.(
          toDocumentChange(document, selection, baseTextStyle),
        );
      }}
      onContentReplace={({ selection }) => {
        const document = replacementsRef.current.shift();
        if (!document) return;
        documentRef.current = document;
        if (replacementsRef.current.length) return;
        setAlignment(document.style.align);
        reportSelection(selection);
      }}
      onSelectionStateChange={state => {
        formatsRef.current = state;
        reportSelection(state.selection);
        const { styles } = state;
        onChangeState?.({
          tag,
          bold: formatState(styles.bold),
          italic: formatState(styles.italic),
          underline: formatState(styles.underline),
          strikeThrough: formatState(styles.strikethrough),
          subscript: formatState(styles.subscript),
          superscript: formatState(styles.superscript),
          link: INACTIVE,
          alignment: alignment ?? textAlign ?? 'left',
        });
      }}
      onKeyboardAction={
        onKeyboardAction &&
        (action => {
          reportSelection(action.selection);
          onKeyboardAction(action);
        })
      }
      onPasteHtml={
        onPasteHtml &&
        (paste => {
          reportSelection(paste.selection);
          onPasteHtml(paste);
        })
      }
      onLinkPress={
        onLinkPress &&
        (({ id, range }) => {
          const [key, url] = JSON.parse(id) as [string | null, string];
          onLinkPress({ id: key ?? '', url, range });
        })
      }
    />
  );
}
