/**
 * Remove inherited text formatting from a source container when Clear is applied.
 * @author Bin Huang
 * @date 2026-10-10
 */
import { FORMAT_FLAGS } from "../../constants";
import type { EditorTextBlockData } from "../../edit/types";
import { isRecord } from "../../utils/common";
import { parseCssDeclarations } from "../../utils/textStyles";

// Normalize CSS and legacy object keys identically; layout/background/border stay.
const TEXT_PROPERTIES = new Set(
  [
    'font',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'fontVariant',
    'fontStretch',
    'fontKerning',
    'fontFeatureSettings',
    'fontVariationSettings',
    'lineHeight',
    'letterSpacing',
    'wordSpacing',
    'color',
    'textTransform',
    'textDecoration',
    'textDecorationLine',
    'textDecorationStyle',
    'textDecorationColor',
    'textDecorationThickness',
    'textShadow',
    'textShadowColor',
    'textShadowOffset',
    'textShadowRadius',
    'bold',
    'italic',
    'underline',
    'strikethrough',
    'size',
  ].map(property => property.toLowerCase()),
);

const TEXT_FORMAT_MASK = Object.values(FORMAT_FLAGS).reduce<number>(
  (mask, flag) => mask | flag,
  0,
);

function isTextProperty(property: string) {
  return TEXT_PROPERTIES.has(property.trim().replace(/-/g, '').toLowerCase());
}

function clearFormat(format: number | string | undefined) {
  if (typeof format === 'number') return format & ~TEXT_FORMAT_MASK;
  // ElementFormat strings (left/center/right/justify) are container alignment.
  if (typeof format === 'string' && /^\d+$/.test(format.trim())) {
    return String(Number(format) & ~TEXT_FORMAT_MASK);
  }
  return format;
}

function clearStyle(style: unknown): unknown {
  if (typeof style === 'string') {
    // Reuse declaration name parsing while retaining layout values verbatim,
    // including duplicate fallback declarations and semicolons in data URLs.
    return style
      .split(';')
      .filter(declaration =>
        Object.keys(parseCssDeclarations(declaration)).every(
          property => !isTextProperty(property),
        ),
      )
      .join(';');
  }
  if (isRecord(style)) {
    return Object.fromEntries(
      Object.entries(style).filter(([property]) => !isTextProperty(property)),
    );
  }
  return style;
}

/** Clear only the current source container; descendant runs remain authoritative. */
export function clearTextFormattingFromSourceNode(
  source: EditorTextBlockData['sourceNode'],
): EditorTextBlockData['sourceNode'] {
  if (!source) return source;
  const cleared = { ...source };
  for (const key of ['format', 'textFormat'] as const) {
    if (source[key] !== undefined) cleared[key] = clearFormat(source[key]);
  }
  for (const key of ['style', 'textStyle'] as const) {
    if (source[key] !== undefined) {
      // Preserve defensive object-shaped legacy values without extending the wire schema.
      cleared[key] = clearStyle(source[key]) as (typeof source)[typeof key];
    }
  }
  return cleared;
}
