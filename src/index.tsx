import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ElementRef, Ref } from 'react';

import NativeText from './InlineTextNativeComponent';
import NativeInput, { Commands } from './InlineTextInputNativeComponent';
import type {
  RichTextInputHandle, RichTextInputProps, RichTextProps, TextChange, TextContentReplacement,
  TextHtmlPaste, TextKeyboardAction, TextLinkPress,
} from './types';

type InputEvent = TextChange | TextContentReplacement | TextKeyboardAction | TextHtmlPaste |
  { focus: boolean } | { flushId: number } | { link: TextLinkPress };

export type {
  InlineStyle,
  InlineStylePatch,
  RichTextInputHandle,
  RichTextInputProps,
  RichTextProps,
  StyledText,
  TextAnnotation,
  TextChange,
  TextContentReplacement,
  TextDefaults,
  TextEdit,
  TextHtmlPaste,
  TextKeyboardAction,
  TextLinkPress,
  TextRange,
  TextSelectionState,
} from './types';

export function RichTextInput({
  ref,
  initialContent,
  defaultStyle,
  onChange,
  onContentReplace,
  onSelectionStateChange,
  onFocus,
  onBlur,
  onKeyboardAction,
  onPasteHtml,
  onLinkPress,
  style,
  ...restProps
}: RichTextInputProps & { ref?: Ref<RichTextInputHandle> }) {
  const input = useRef<ElementRef<typeof NativeInput>>(null);
  const [initial] = useState(() => JSON.stringify(initialContent));
  const [height, setHeight] = useState(24);
  const nextRequestId = useRef(0);
  const pendingFlushes = useRef(new Map<number, { resolve: () => void; reject: (error: Error) => void }>());

  useEffect(() => {
    const flushes = pendingFlushes.current;
    return () => {
      for (const { reject } of flushes.values()) reject(new Error('RichTextInput unmounted before flushing edits'));
      flushes.clear();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    focus() {
      if (input.current) Commands.focus(input.current);
    },
    blur() {
      if (input.current) Commands.blur(input.current);
    },
    setSelection({ start, end }) {
      if (input.current) Commands.setSelection(input.current, start, end);
    },
    setCaretFromPoint(x, y) {
      if (input.current) Commands.setCaretFromPoint(input.current, x, y);
    },
    applyStyle(patch, selection) {
      if (input.current) {
        Commands.applyStyle(input.current, JSON.stringify({ patch, selection }));
      }
    },
    replaceContent(content, { start, end }) {
      if (input.current) {
        Commands.replaceContent(input.current, JSON.stringify(content), start, end);
      }
    },
    async flushEdits() {
      const view = input.current;
      if (!view) return;
      const requestId = ++nextRequestId.current;
      await new Promise<void>((resolve, reject) => {
        pendingFlushes.current.set(requestId, { resolve, reject });
        Commands.flushEdits(view, requestId);
      });
    },
  }), []);

  return (
    <NativeInput
      {...restProps}
      ref={input}
      style={[{ height }, style]}
      initialContent={initial}
      defaultTextStyle={JSON.stringify(defaultStyle)}
      interceptStructuralKeys={Boolean(onKeyboardAction)}
      interceptHtmlPaste={Boolean(onPasteHtml)}
      onDocumentChange={event => {
        const change: InputEvent = JSON.parse(event.nativeEvent.payload);
        if ('edit' in change) {
          onChange?.(change);
        } else if ('content' in change) {
          onContentReplace?.(change);
        } else if ('focus' in change) {
          (change.focus ? onFocus : onBlur)?.();
        } else if ('key' in change) {
          onKeyboardAction?.(change);
        } else if ('html' in change) {
          onPasteHtml?.(change);
        } else if ('link' in change) {
          onLinkPress?.(change.link);
        } else {
          const pending = pendingFlushes.current.get(change.flushId);
          pendingFlushes.current.delete(change.flushId);
          pending?.resolve();
        }
      }}
      onSelectionState={onSelectionStateChange && (event => {
        onSelectionStateChange(JSON.parse(event.nativeEvent.payload));
      })}
      onContentHeight={event => setHeight(event.nativeEvent.height)}
    />
  );
}

export function RichText({
  ref, content, defaultStyle, style, onLinkPress, ...restProps
}: RichTextProps & { ref?: Ref<ElementRef<typeof NativeText>> }) {
  const [height, setHeight] = useState(24);

  return (
    <NativeText
      {...restProps}
      ref={ref}
      style={[{ height }, style]}
      content={JSON.stringify(content)}
      defaultTextStyle={JSON.stringify(defaultStyle)}
      onLinkPress={onLinkPress && (event => onLinkPress(JSON.parse(event.nativeEvent.payload)))}
      onContentHeight={event => setHeight(event.nativeEvent.height)}
    />
  );
}
