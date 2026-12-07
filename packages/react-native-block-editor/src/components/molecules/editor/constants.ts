/**
 * editor/constants — 富文本编辑器共享常量。
 *
 * 包含 FORMAT_FLAGS 位掩码、默认段落样式等，
 * 被 view、edit、serialization 三层共用。
 *
 * Source-of-truth 在此文件。
 */
import type { TextStyle, ViewStyle } from 'react-native';

export const REM_IN_PX = 16;

// Web origin/release: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:667.
export const EDITOR_LINK_STYLE = {
  color: '#2081FF',
  textDecorationLine: 'none',
} as const;

// Web origin/release: lexical/constants/defaultFontSizes.ts:1–2.
export const EDITOR_BODY_FONT_SIZE = 14;

/** Preserve the existing minimum line height for list items. */
export const EDITOR_TEXT_LINE_HEIGHT = 26;

// Web origin/release: lexical/constants/defaultLineSpacing.ts:1.
const EDITOR_PARAGRAPH_LINE_HEIGHT_RATIO = 1.6;

export function getEditorParagraphLineHeight(
  fontSize = EDITOR_BODY_FONT_SIZE,
  lineHeight?: number,
) {
  // Earlier editor versions stored the Body defaults as 20, 22 or 26.
  const legacyBodyLineHeight =
    fontSize === EDITOR_BODY_FONT_SIZE &&
    (lineHeight === 20 ||
      lineHeight === 22 ||
      lineHeight === EDITOR_TEXT_LINE_HEIGHT);
  if (lineHeight !== undefined && !legacyBodyLineHeight) return lineHeight;
  return Math.round(fontSize * EDITOR_PARAGRAPH_LINE_HEIGHT_RATIO * 100) / 100;
}

export const EDITOR_BODY_LINE_HEIGHT = getEditorParagraphLineHeight();

export const DEFAULT_PARAGRAPH_TEXT_STYLE: TextStyle = {
  color: '#000',
  fontSize: EDITOR_BODY_FONT_SIZE,
  fontWeight: '400',
  lineHeight: EDITOR_BODY_LINE_HEIGHT,
};

/** Space reserved for the shared block drag handle. */
export const EDITOR_DRAG_HANDLE_GUTTER_WIDTH = 32;

/** iOS selection grabbers can begin slightly outside the native text input frame. */
export const EDITOR_TEXT_SELECTION_TOUCH_PADDING = 16;

/** Existing side gap used by editor controls without narrowing the document. */
export const EDITOR_SELECTION_GUTTER_WIDTH = 16;

/** Lifted block opacity shared by animation and shadow compensation. */
export const EDITOR_BLOCK_DRAG_OPACITY = 0.75;

/** Shared selection and lifted block outline. */
export const EDITOR_BLOCK_SELECTION_BORDER = {
  borderWidth: 1,
  borderColor: '#3379F7',
  borderRadius: 2,
} as const satisfies ViewStyle;

export const FORMAT_FLAGS = {
  bold: 1,
  italic: 2,
  strikethrough: 4,
  underline: 8,
  code: 16,
  subscript: 32,
  superscript: 64,
  highlight: 128,
  lowercase: 256,
  uppercase: 512,
  capitalize: 1024,
} as const;
