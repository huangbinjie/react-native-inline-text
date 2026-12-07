/**
 * view/styles — 只读渲染层样式。
 *
 * `richTextStyles` 的 source-of-truth 在 `../styles.ts`，此文件 re-export。
 * `htmlTagStyles` 是 view 专有（react-native-render-html 用）。
 */
import type { MixedStyleDeclaration } from 'react-native-render-html';

import { colors } from "../../../../themes/appTheme";

import {
  EDITOR_BODY_FONT_SIZE,
  EDITOR_BODY_LINE_HEIGHT,
  EDITOR_LINK_STYLE,
} from '../constants';

export { richTextStyles } from '../styles';

/** Default heading typography shared by the HTML and structured renderers. */
export const htmlHeadingTypography = {
  h1: { fontSize: 30, fontWeight: '700', lineHeight: 42 },
  h2: { fontSize: 20, fontWeight: '700', lineHeight: 28 },
  h3: { fontSize: 16, fontWeight: '700', lineHeight: 26 },
  h4: { fontSize: 14, fontWeight: '700', lineHeight: 19.6 },
  h5: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
  h6: { fontSize: 12, fontWeight: '700', lineHeight: 17 },
} as const;

export const htmlTagStyles: Record<string, MixedStyleDeclaration> = {
  a: EDITOR_LINK_STYLE,
  blockquote: {
    borderLeftColor: colors.shades[200],
    borderLeftWidth: 3,
    color: colors.shades[600],
    marginBottom: 0,
    paddingLeft: 12,
  },
  body: {
    color: colors.shades[900],
    fontSize: EDITOR_BODY_FONT_SIZE,
    lineHeight: EDITOR_BODY_LINE_HEIGHT,
    margin: 0,
    padding: 0,
  },
  code: {
    backgroundColor: colors.shades.a5,
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  ...Object.fromEntries(
    Object.entries(htmlHeadingTypography).map(([tag, typography]) => [
      tag,
      { ...typography, marginBottom: 0 },
    ]),
  ),
  hr: {
    backgroundColor: colors.shades[100],
    borderWidth: 0,
    height: 1,
    marginVertical: 12,
  },
  img: {
    borderRadius: 12,
  },
  li: {
    marginBottom: 0,
  },
  ol: {
    marginBottom: 0,
    paddingLeft: 18,
  },
  p: {
    marginBottom: 0,
  },
  ul: {
    marginBottom: 0,
    paddingLeft: 18,
  },
};
