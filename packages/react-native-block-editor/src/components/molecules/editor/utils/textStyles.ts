/**
 * editor/utils/textStyles — 文本样式解析和合并工具。
 *
 * 处理 CSS 内联样式、format 位掩码到 RN TextStyle 的转换。
 * 被 view、edit、serialization 三层共用。
 *
 * Source-of-truth 在此文件。
 */
import { isNumber, isString } from 'es-toolkit';
import { StyleSheet, type TextStyle } from 'react-native';

import { DEFAULT_PARAGRAPH_TEXT_STYLE, FORMAT_FLAGS } from '../constants';
import type { RichTextNode } from '../types';
import { parseLength } from './common';
import { parseCssFontFamily } from './fontFamily';

/**
 * RN 0.87 生成版样式类型（TextStyle 等）属性全为 readonly（TS2540），
 * 而本文件的解析管线需要逐属性赋值构建样式对象。用 `-readonly` mapped
 * type 得到同结构的可写版本；`Writable<T>` 可整体赋给 readonly 的 `T`。
 */
type Writable<T extends object> = { -readonly [K in keyof T]: T[K] };

export function parseCssDeclarations(
  ...styleValues: Array<string | null | undefined>
) {
  const declarations: Record<string, string> = {};

  for (const styleValue of styleValues) {
    if (!styleValue) {
      continue;
    }

    for (const declaration of styleValue.split(';')) {
      const separatorIndex = declaration.indexOf(':');

      if (separatorIndex < 0) {
        continue;
      }

      const property = declaration
        .slice(0, separatorIndex)
        .trim()
        .toLowerCase();
      const value = declaration.slice(separatorIndex + 1).trim();

      if (property && value) {
        declarations[property] = value;
      }
    }
  }

  return declarations;
}

function normalizeFontWeight(value?: string | null): TextStyle['fontWeight'] {
  const normalized = value?.trim().toLowerCase();

  switch (normalized) {
    case 'normal':
      return '400';
    case 'medium':
      return '500';
    case 'semibold':
    case 'semi-bold':
      return '600';
    case 'bold':
      return '700';
    case '100':
    case '200':
    case '300':
    case '400':
    case '500':
    case '600':
    case '700':
    case '800':
    case '900':
      return normalized;
    default:
      return undefined;
  }
}

function normalizeTextDecoration(
  value?: string | null,
): TextStyle['textDecorationLine'] {
  const parts = value?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const decorations: string[] = [];

  if (parts.includes('underline')) {
    decorations.push('underline');
  }

  if (parts.includes('line-through') || parts.includes('strikethrough')) {
    decorations.push('line-through');
  }

  if (decorations.length === 0 && parts.includes('none')) {
    return 'none';
  }

  return decorations.length > 0
    ? (decorations.join(' ') as TextStyle['textDecorationLine'])
    : undefined;
}

function normalizeTextTransform(
  value?: string | null,
): TextStyle['textTransform'] {
  const normalized = value?.trim().toLowerCase();

  switch (normalized) {
    case 'capitalize':
    case 'lowercase':
    case 'uppercase':
      return normalized;
    default:
      return undefined;
  }
}

function parseCssLineHeight(
  value?: string | null,
  fontSize?: number,
): number | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (!normalized || normalized === 'normal' || normalized === 'auto') {
    return undefined;
  }

  if (normalized.endsWith('%')) {
    return undefined;
  }

  const numeric = Number.parseFloat(normalized);

  if (!Number.isFinite(numeric)) {
    return undefined;
  }

  if (!/[a-z%]/i.test(normalized)) {
    const baseFontSize =
      isNumber(fontSize) && Number.isFinite(fontSize)
        ? fontSize
        : (DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize ?? 14);

    return Math.round(numeric * baseFontSize * 100) / 100;
  }

  return parseLength(normalized);
}

export function parseCssTextStyle(
  ...styleValues: Array<string | null | undefined>
) {
  const declarations = parseCssDeclarations(...styleValues);
  // 可写版本逐属性赋值，最终仍兼容 TextStyle（见 Writable 注释）。
  const style: Writable<TextStyle> = {};

  const fontSize = parseLength(declarations['font-size']);
  if (fontSize !== undefined) {
    style.fontSize = fontSize;
  }

  const lineHeight = parseCssLineHeight(declarations['line-height'], fontSize);
  if (lineHeight !== undefined) {
    style.lineHeight = lineHeight;
  }

  const fontWeight = normalizeFontWeight(declarations['font-weight']);
  if (fontWeight) {
    style.fontWeight = fontWeight;
  }

  const fontFamily = parseCssFontFamily(declarations['font-family'], true);
  if (fontFamily) {
    style.fontFamily = fontFamily;
  }

  const fontStyle = declarations['font-style']?.trim().toLowerCase();
  if (fontStyle === 'italic' || fontStyle === 'oblique') {
    style.fontStyle = 'italic';
    // Preserve the request; the font layer checks style availability and handles fallback.
  } else if (fontStyle === 'normal') {
    style.fontStyle = 'normal';
  }

  if (declarations.color) {
    style.color = declarations.color;
  }

  if (declarations['background-color']) {
    style.backgroundColor = declarations['background-color'];
  }

  const letterSpacing = parseLength(declarations['letter-spacing']);
  if (letterSpacing !== undefined) {
    style.letterSpacing = letterSpacing;
  }

  if (declarations['text-align']) {
    style.textAlign = declarations['text-align'] as TextStyle['textAlign'];
  }

  const textTransform = normalizeTextTransform(declarations['text-transform']);
  if (textTransform) {
    style.textTransform = textTransform;
  }

  const textDecoration = normalizeTextDecoration(
    declarations['text-decoration-line'] ?? declarations['text-decoration'],
  );
  if (textDecoration) {
    style.textDecorationLine = textDecoration;
  }

  return style;
}

export function getFormatBitmask(format?: number | string) {
  if (isNumber(format)) {
    return format;
  }

  if (isString(format)) {
    const trimmed = format.trim();

    if (!trimmed) {
      return 0;
    }

    return Number.parseInt(trimmed, 10);
  }

  return Number.NaN;
}

export function resolveFormatStyle(
  format?: number | string,
  options?: { includeScriptStyle?: boolean },
) {
  // Block-level alignment is encoded as a string ("left" | "center" | "right" | "justify").
  // Inline format is encoded as a numeric bitmask.
  if (isString(format)) {
    const trimmed = format.trim().toLowerCase();
    if (
      trimmed === 'left' ||
      trimmed === 'center' ||
      trimmed === 'right' ||
      trimmed === 'justify'
    ) {
      return { textAlign: trimmed } as TextStyle;
    }
    if (!trimmed) {
      return {} as TextStyle;
    }
    // Fall through: try parsing as numeric string (legacy).
  }

  const bitmask = getFormatBitmask(format);

  if (!Number.isFinite(bitmask)) {
    return {} as TextStyle;
  }

  const style: Writable<TextStyle> = {};
  const textDecorations: string[] = [];

  if (bitmask & FORMAT_FLAGS.bold) {
    style.fontWeight = '700';
  }

  if (bitmask & FORMAT_FLAGS.italic) {
    style.fontStyle = 'italic';
  }

  if (bitmask & FORMAT_FLAGS.strikethrough) {
    textDecorations.push('line-through');
  }

  if (bitmask & FORMAT_FLAGS.underline) {
    textDecorations.push('underline');
  }

  const hasScriptFormat =
    (bitmask & FORMAT_FLAGS.subscript) !== 0 ||
    (bitmask & FORMAT_FLAGS.superscript) !== 0;

  if (options?.includeScriptStyle !== false && hasScriptFormat) {
    const baseFontSize =
      isNumber(style.fontSize) && Number.isFinite(style.fontSize)
        ? style.fontSize
        : 14;

    style.fontSize = Math.max(10, Math.round(baseFontSize * 0.72));
    style.lineHeight = Math.max(14, Math.round(baseFontSize * 1));
  }

  if (bitmask & FORMAT_FLAGS.code) {
    style.backgroundColor = 'rgba(0,0,0,.05)';
  }

  if (bitmask & FORMAT_FLAGS.highlight) {
    // Older documents store the highlight flag without a background color.
    style.backgroundColor = '#C3F570';
    style.color = DEFAULT_PARAGRAPH_TEXT_STYLE.color;
  }

  if (bitmask & FORMAT_FLAGS.lowercase) {
    style.textTransform = 'lowercase';
  } else if (bitmask & FORMAT_FLAGS.uppercase) {
    style.textTransform = 'uppercase';
  } else if (bitmask & FORMAT_FLAGS.capitalize) {
    style.textTransform = 'capitalize';
  }

  if (textDecorations.length > 0) {
    style.textDecorationLine = textDecorations.join(
      ' ',
    ) as TextStyle['textDecorationLine'];
  }

  return style;
}

export function mergeTextStyles(
  ...styles: Array<TextStyle | undefined>
): Writable<TextStyle> {
  // StyleSheet.flatten 输出即新对象（浅合并），返回可写类型供
  // view / edit 渲染层逐属性覆写（如 textStyle.lineHeight = ...）；
  // Writable<TextStyle> 始终兼容 TextStyle。
  return StyleSheet.flatten(styles) as Writable<TextStyle>;
}

export function getLineHeight(style: TextStyle, fallbackFontSize = 14) {
  if (isNumber(style.lineHeight) && Number.isFinite(style.lineHeight)) {
    return style.lineHeight;
  }

  const fontSize =
    isNumber(style.fontSize) && Number.isFinite(style.fontSize)
      ? style.fontSize
      : fallbackFontSize;

  return Math.round(fontSize * 1.4 * 100) / 100;
}

// ---------------------------------------------------------------------------
// 内联上下文合并
// ---------------------------------------------------------------------------

function mergeStyleString(
  firstStyle?: string | null,
  secondStyle?: string | null,
) {
  return [firstStyle, secondStyle].filter(Boolean).join('; ') || undefined;
}

function mergeFormatValue(
  firstFormat?: number | string,
  secondFormat?: number | string,
) {
  const firstBitmask =
    firstFormat == null ? Number.NaN : Number.parseInt(`${firstFormat}`, 10);
  const secondBitmask =
    secondFormat == null ? Number.NaN : Number.parseInt(`${secondFormat}`, 10);

  if (Number.isFinite(firstBitmask) && Number.isFinite(secondBitmask)) {
    return firstBitmask | secondBitmask;
  }

  return secondFormat ?? firstFormat;
}

export function mergeInlineContextNode(
  parentNode: RichTextNode,
  node: RichTextNode,
): RichTextNode {
  return {
    ...parentNode,
    format: mergeFormatValue(parentNode.format, node.format),
    style: mergeStyleString(parentNode.style, node.style),
    textFormat: mergeFormatValue(parentNode.textFormat, node.textFormat),
    textStyle: mergeStyleString(parentNode.textStyle, node.textStyle),
  };
}
