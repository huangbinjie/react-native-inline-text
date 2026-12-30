/**
 * EnrichedInput — editor-facing text surface, font resolution and drag reservation.
 */
import React, { useLayoutEffect } from 'react';
import { type ColorValue, StyleSheet, type TextStyle } from 'react-native';
import type { TextHtmlPaste } from 'react-native-inline-text';
import Animated, { useAnimatedRef } from 'react-native-reanimated';

import { EDITOR_LINK_STYLE } from "../../constants";
import { useOptionalRteHost } from "../context/RteHostContext";
import { useRteFontResolver } from "../fonts/useRteFontResources";
import {
  DEFAULT_EDITOR_TEXT_STYLE,
  EDITOR_TEXT_INPUT_MIN_HEIGHT,
} from "./constants";
import { colors } from "../../../../../themes/appTheme";

import { useSortableDrag } from '../SortableBlockList';
import { InlineTextInput } from './InlineTextInput';
import type {
  EditorInputDocument,
  EditorTextFormatState,
  EditorTextInputHandle,
  EditorTextLinkPress,
  InlineTextDocumentChange,
} from './inlineTextInputTypes';
import { getEditorNativeTextStyle } from './text-styles';
import type {
  EditorTextRun,
  EditorTextSelectionRange,
  EditorTextStyle,
} from './types';

export function getEnrichedInputBaseTextStyle(
  style: EditorTextStyle,
): TextStyle {
  const textStyle = getEditorNativeTextStyle(style);
  return {
    color: textStyle.color,
    fontFamily: textStyle.fontFamily,
    fontSize: textStyle.fontSize,
    fontWeight: textStyle.fontWeight,
    textAlign: textStyle.textAlign,
    lineHeight:
      textStyle.fontSize === DEFAULT_EDITOR_TEXT_STYLE.fontSize &&
      textStyle.lineHeight === 20
        ? DEFAULT_EDITOR_TEXT_STYLE.lineHeight
        : textStyle.lineHeight,
    fontStyle: 'normal',
  };
}

interface EditorEnrichedTextInputProps {
  onLinkPress?: (blockId: string, event: EditorTextLinkPress) => void;
  autoFocus?: boolean;
  blockId: string;
  initialDocument: EditorInputDocument;
  tag?: string;
  onDocumentChange?: (
    blockId: string,
    change: InlineTextDocumentChange,
  ) => void;
  sourceRuns?: readonly EditorTextRun[];
  baseTextStyle?: EditorTextStyle;
  editable?: boolean;
  inputRef?: React.RefObject<EditorTextInputHandle | null>;
  onBlur?: () => void;
  onChangeSelection?: (
    blockId: string,
    selection: EditorTextSelectionRange,
  ) => void;
  onChangeState?: (blockId: string, state: EditorTextFormatState) => void;
  onFocus: () => void;
  onKeyPress?: (blockId: string, key: string, shiftKey?: boolean) => void;
  onPasteHtml?: (blockId: string, event: TextHtmlPaste) => void;
  singleLine?: boolean;
  placeholder?: string;
  placeholderTextColor?: ColorValue;
  style?: TextStyle;
  /** The requested face is registered alongside the base face. */
  requestedFontStyle?: 'normal' | 'italic';
  testID: string;
}

export function EditorEnrichedTextInput({
  autoFocus = false,
  blockId,
  initialDocument,
  tag,
  onDocumentChange,
  sourceRuns,
  baseTextStyle,
  editable = true,
  inputRef,
  onBlur,
  onChangeSelection,
  onChangeState,
  onFocus,
  onKeyPress,
  onLinkPress,
  onPasteHtml,
  singleLine,
  placeholder,
  placeholderTextColor,
  requestedFontStyle,
  style,
  testID,
}: EditorEnrichedTextInputProps) {
  const host = useOptionalRteHost();
  const htmlStyle = {
    ...host?.widgetRegistry.getByKey('text')?.textBlocks?.native?.htmlStyle,
    a: EDITOR_LINK_STYLE,
  };
  const drag = useSortableDrag();
  const dragInputRef = useAnimatedRef<Animated.View>();
  const reserveTextInput = drag?.reserveTextInput;
  const focusReservationRef = React.useRef<(() => void) | null>(null);
  const releaseFocusReservation = React.useCallback(() => {
    focusReservationRef.current?.();
    focusReservationRef.current = null;
  }, []);
  const reserveFocusedInput = React.useCallback(() => {
    releaseFocusReservation();
    focusReservationRef.current = reserveTextInput?.(dragInputRef) ?? null;
  }, [dragInputRef, releaseFocusReservation, reserveTextInput]);
  useLayoutEffect(() => {
    if (!autoFocus) return;
    reserveFocusedInput();
    return releaseFocusReservation;
  }, [autoFocus, releaseFocusReservation, reserveFocusedInput]);
  React.useEffect(() => releaseFocusReservation, [releaseFocusReservation]);

  const requestedFamily = style?.fontFamily ?? host?.defaultFontFamily;
  const requestedWeight =
    style?.fontWeight === 'bold'
      ? 700
      : Number.parseInt(String(style?.fontWeight ?? 400), 10) || 400;
  // Bold is applied by native inline traits. Start with the regular face so
  // a range whose bold flag is cleared can render in that face.
  const baseWeight = requestedWeight === 700 ? 400 : requestedWeight;
  const resolveFontFamily = useRteFontResolver([
    { family: requestedFamily, weight: baseWeight, italic: false },
    ...(requestedWeight !== baseWeight
      ? [{ family: requestedFamily, weight: requestedWeight, italic: false }]
      : []),
    ...(requestedFontStyle === 'italic'
      ? [{ family: requestedFamily, weight: requestedWeight, italic: true }]
      : []),
  ]);
  const flattenedStyle: TextStyle = {
    ...styles.enrichedInput,
    ...style,
    fontFamily: resolveFontFamily(requestedFamily, {
      fontWeight: baseWeight === requestedWeight ? style?.fontWeight : '400',
      fontStyle: 'normal',
    }),
  };

  const input = (
    <InlineTextInput
      autoFocus={autoFocus}
      editable={editable}
      ref={inputRef}
      initialDocument={initialDocument}
      tag={tag}
      sourceRuns={sourceRuns}
      baseTextStyle={baseTextStyle}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      singleLine={singleLine}
      scrollEnabled={singleLine === true}
      onLinkPress={
        !host?.disableLinkNavigation && onLinkPress
          ? event => onLinkPress(blockId, event)
          : undefined
      }
      spellCheck={false}
      onBlur={() => {
        releaseFocusReservation();
        onBlur?.();
      }}
      onFocus={() => {
        reserveFocusedInput();
        onFocus();
      }}
      onDocumentChange={
        onDocumentChange && (change => onDocumentChange(blockId, change))
      }
      onChangeSelection={selection => onChangeSelection?.(blockId, selection)}
      onChangeState={state => onChangeState?.(blockId, state)}
      onKeyboardAction={
        onKeyPress &&
        (({ key, shiftKey }) => onKeyPress(blockId, key, shiftKey))
      }
      onPasteHtml={onPasteHtml && (paste => onPasteHtml(blockId, paste))}
      htmlStyle={htmlStyle}
      selectionColor="#3379F7"
      style={flattenedStyle}
      testID={testID}
    />
  );
  return drag ? (
    <Animated.View ref={dragInputRef} collapsable={false}>
      {input}
    </Animated.View>
  ) : (
    input
  );
}

const styles = StyleSheet.create({
  enrichedInput: {
    color: colors.shades[900],
    fontSize: DEFAULT_EDITOR_TEXT_STYLE.fontSize,
    lineHeight: 22,
    minHeight: EDITOR_TEXT_INPUT_MIN_HEIGHT,
    padding: 0,
    paddingVertical: 0,
  },
});
