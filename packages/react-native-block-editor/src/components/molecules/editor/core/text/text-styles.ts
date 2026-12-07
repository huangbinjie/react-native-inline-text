/**
 * text-styles — EditorTextStyle ↔ React Native TextStyle 转换。
 *
 * 用于将编辑器内部的文本样式模型转为 RN 原生样式。
 * EnrichedInput 通过这些函数获取实际的渲染样式。
 */
import type { TextStyle } from 'react-native';

import {
  TEXT_FONT_OPTIONS,
  TEXT_SIZE_PRESETS,
} from "./constants";
import type { EditorTextStyle } from "./types";
import { colors } from "../../../../../themes/appTheme";

/** 将 EditorTextStyle 转为 RN TextStyle（不含 italic skewX 替换）。 */
export function getEditorNativeTextStyle(style: EditorTextStyle): TextStyle {
  const sizePreset = TEXT_SIZE_PRESETS[style.size];
  const fontOption = TEXT_FONT_OPTIONS.find(
    option => option.value === style.fontFamily,
  );
  const textDecorations: Array<'line-through' | 'underline'> = [];

  if (style.strikethrough) {
    textDecorations.push('line-through');
  }

  if (style.underline) {
    textDecorations.push('underline');
  }

  const nativeFontFamily =
    fontOption?.nativeFontFamily ??
    (style.fontFamily !== 'system' ? style.fontFamily : undefined);

  return {
    color: style.color ?? colors.shades[900],
    fontSize: style.fontSize ?? sizePreset.fontSize,
    fontStyle: style.italic ? 'italic' : 'normal',
    fontWeight: style.bold ? '700' : '400',
    lineHeight: style.lineHeight ?? sizePreset.lineHeight,
    textAlign: style.align,
    ...(textDecorations.length
      ? {
          textDecorationLine: textDecorations.join(
            ' ',
          ) as TextStyle['textDecorationLine'],
        }
      : null),
    ...(nativeFontFamily ? { fontFamily: nativeFontFamily } : null),
  };
}
