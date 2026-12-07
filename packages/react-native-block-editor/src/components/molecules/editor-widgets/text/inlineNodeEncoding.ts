/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Default text and variable leaf encoding.
 */
import { FORMAT_FLAGS } from '../../editor/constants';
import {
  TEXT_FONT_OPTIONS,
  TEXT_SIZE_PRESETS,
} from '../../editor/core/text/constants';
import type { EditorTextRun, EditorTextStyle } from '../../editor/edit/types';
import type { RichTextNode } from '../../editor/types';

function getTextFormat(style: EditorTextStyle) {
  let format = 0;

  if (style.bold) {
    format |= FORMAT_FLAGS.bold;
  }

  if (style.italic) {
    format |= FORMAT_FLAGS.italic;
  }

  if (style.strikethrough) {
    format |= FORMAT_FLAGS.strikethrough;
  }

  if (style.underline) {
    format |= FORMAT_FLAGS.underline;
  }

  if (style.subscript) {
    format |= FORMAT_FLAGS.subscript;
  }

  if (style.superscript) {
    format |= FORMAT_FLAGS.superscript;
  }

  return format;
}

function buildInlineStyleString(style: EditorTextStyle, colorExplicit = false) {
  const sizePreset = TEXT_SIZE_PRESETS[style.size];
  const fontOption = TEXT_FONT_OPTIONS.find(
    option => option.value === style.fontFamily,
  );
  const fontSize = style.fontSize ?? sizePreset.fontSize;
  const lineHeight = style.lineHeight ?? sizePreset.lineHeight;

  // 默认黑色保持继承；显式选择的黑色是正文覆盖，必须保存以便切主题后保持原色。
  const normalizedColor = style.color?.toLowerCase();
  const isDefaultBlackColor =
    normalizedColor === '#000' ||
    normalizedColor === '#000000' ||
    normalizedColor === 'rgb(0,0,0)' ||
    normalizedColor === 'rgb(0, 0, 0)';

  return [
    `font-size: ${fontSize}px`,
    `line-height: ${lineHeight}px`,
    `font-weight: ${style.fontWeight ?? (style.bold ? 700 : 400)}`,
    `font-style: ${style.italic ? 'italic' : 'normal'}`,
    style.letterSpacing !== undefined
      ? `letter-spacing: ${style.letterSpacing}px`
      : null,
    style.backgroundColor ? `background-color: ${style.backgroundColor}` : null,
    style.color && (colorExplicit || !isDefaultBlackColor)
      ? `color: ${style.color}`
      : null,
    style.fontFamily !== 'system'
      ? `font-family: ${fontOption?.cssValue ?? style.fontFamily}`
      : null,
  ]
    .filter(Boolean)
    .join('; ');
}

export function buildParagraphStyleString(style: EditorTextStyle) {
  return `text-align: ${style.align};`;
}

function buildInlineTextNode(
  text: string,
  style: EditorTextStyle,
  colorExplicit = false,
) {
  return {
    format: getTextFormat(style),
    style: buildInlineStyleString(style, colorExplicit),
    text,
    type: 'extended-text',
  } satisfies RichTextNode;
}

export function splitRunsIntoLines(runs: EditorTextRun[]) {
  const lines: EditorTextRun[][] = [[]];

  runs.forEach(run => {
    const parts = run.text.split('\n');

    parts.forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
      }

      if (!part) {
        return;
      }

      lines[lines.length - 1]?.push({
        ...(run.colorExplicit ? { colorExplicit: true } : {}),
        ...(run.inlineContainers
          ? { inlineContainers: run.inlineContainers }
          : {}),
        link: run.link ? { ...run.link, text: part } : null,
        protectedToken: run.protectedToken ?? null,
        style: { ...run.style },
        text: part,
      });
    });
  });

  return lines;
}

export function buildInlineNodeFromRun(run: EditorTextRun) {
  // Web PR #16945: editable variables use the `variable` TextNode wire type.
  if (run.protectedToken) {
    return {
      detail: 0,
      format: getTextFormat(run.style),
      hasUserStyle: true,
      mode: 'token',
      style: buildInlineStyleString(run.style, run.colorExplicit),
      text: run.text,
      type: 'variable',
      variableName: run.protectedToken,
      version: 1,
    } satisfies RichTextNode;
  }

  return buildInlineTextNode(run.text, run.style, run.colorExplicit);
}
