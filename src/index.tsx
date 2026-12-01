import { useImperativeHandle, useRef, useState } from 'react';
import type { ElementRef, Ref } from 'react';

import NativeText from './InlineTextNativeComponent';
import NativeInput, { Commands } from './InlineTextInputNativeComponent';
import type { RichTextInputHandle, RichTextInputProps, RichTextProps, TextChange, TextContentReplacement } from './types';

export type {
  InlineStyle,
  InlineStylePatch,
  RichTextInputHandle,
  RichTextInputProps,
  RichTextProps,
  StyledText,
  TextChange,
  TextContentReplacement,
  TextEdit,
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
  style,
  ...restProps
}: RichTextInputProps & { ref?: Ref<RichTextInputHandle> }) {
  const input = useRef<ElementRef<typeof NativeInput>>(null);
  const [initial] = useState(() => JSON.stringify(initialContent));
  const [height, setHeight] = useState(24);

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
  }), []);

  return (
    <NativeInput
      {...restProps}
      ref={input}
      style={[{ height }, style]}
      initialContent={initial}
      defaultTextStyle={JSON.stringify(defaultStyle)}
      onDocumentChange={(onChange || onContentReplace) && (event => {
        const change: TextChange | TextContentReplacement = JSON.parse(event.nativeEvent.payload);
        if ('edit' in change) {
          onChange?.(change);
        } else {
          onContentReplace?.(change);
        }
      })}
      onSelectionState={onSelectionStateChange && (event => {
        onSelectionStateChange(JSON.parse(event.nativeEvent.payload));
      })}
      onContentHeight={event => setHeight(event.nativeEvent.height)}
    />
  );
}

export function RichText({ content, defaultStyle, style, ...restProps }: RichTextProps) {
  const [height, setHeight] = useState(24);

  return (
    <NativeText
      {...restProps}
      style={[{ height }, style]}
      content={JSON.stringify(content)}
      defaultTextStyle={JSON.stringify(defaultStyle)}
      onContentHeight={event => setHeight(event.nativeEvent.height)}
    />
  );
}
