/**
 * view/utils/fontFamily — 字体族映射工具。
 * CSS 字体名 ↔ React Native 字体族的双向映射。
 */
import { Platform, type TextStyle } from 'react-native';

import { MONOSPACED_FONT } from '../core/fonts/fontRuntime';
import type { RichTextRenderContext } from '../types';

/** Pure renderers consume a font-layer adapter instead of resource readiness. */
export function resolveRenderFontFamily(
  context: Pick<RichTextRenderContext, 'resolveFontFamily'>,
  family: string | undefined,
  style: Pick<TextStyle, 'fontWeight' | 'fontStyle'> = {},
) {
  return context.resolveFontFamily
    ? context.resolveFontFamily(family, style)
    : family;
}

const SYSTEM_FONT_FAMILY = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

const SERIF_FONT_FAMILY = Platform.select({
  ios: 'Times New Roman',
  android: 'serif',
  default: 'serif',
});

const FONT_FAMILY_ALIASES: Record<string, string> = {
  '-apple-system': SYSTEM_FONT_FAMILY,
  'sans serif': SYSTEM_FONT_FAMILY,
  'sans-serif': SYSTEM_FONT_FAMILY,
  system: SYSTEM_FONT_FAMILY,
  'system-ui': SYSTEM_FONT_FAMILY,
  'ui-sans-serif': SYSTEM_FONT_FAMILY,
  mono: MONOSPACED_FONT,
  monospace: MONOSPACED_FONT,
  'ui-monospace': MONOSPACED_FONT,
  serif: SERIF_FONT_FAMILY,
  'ui-serif': SERIF_FONT_FAMILY,
};

/**
 * CSS 通用字体族关键字（spec generic families）。它们没有对应的 native
 * 字体名，匹配到时直接放弃该 candidate，让平台回落到默认字体。
 */
const CSS_GENERIC_FAMILY_KEYWORDS = [
  'cursive',
  'fantasy',
  'emoji',
  'math',
  'fangsong',
];

function normalizeFontFamilyCandidate(value: string) {
  return value.replace(/^['"]+|['"]+$/g, '').trim();
}

export function parseCssFontFamily(
  value?: string | null,
  allowNamedFonts = false,
) {
  if (!value) {
    return undefined;
  }

  const candidates = value
    .split(',')
    .map(normalizeFontFamilyCandidate)
    .filter(Boolean);

  for (const candidate of candidates) {
    const normalized = candidate.toLowerCase();

    if (
      normalized === 'inherit' ||
      normalized === 'initial' ||
      normalized === 'revert' ||
      normalized === 'revert-layer' ||
      normalized === 'unset' ||
      normalized.startsWith('var(')
    ) {
      continue;
    }

    // Map CSS generic families here and let the host resolve named faces.
    if (FONT_FAMILY_ALIASES[normalized]) return FONT_FAMILY_ALIASES[normalized];
    if (CSS_GENERIC_FAMILY_KEYWORDS.includes(normalized)) return undefined;
    return allowNamedFonts ? candidate : undefined;
  }

  return undefined;
}
