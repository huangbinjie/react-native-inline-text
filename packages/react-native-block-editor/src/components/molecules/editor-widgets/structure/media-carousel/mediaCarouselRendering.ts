/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Native media carousel layout and ordered image-link projection.
 */
import { omit } from 'es-toolkit';
import type { ViewStyle } from 'react-native';

import type { RichTextNode } from "../../../editor/types";
import { spacing } from "../../../../../themes/designTheme";

import { resolveCssDimension } from '../../../editor/utils/common';
import { rteNodeAlignSelf } from '../../shared/rteNodePosition';

export const MEDIA_CAROUSEL_RATIO = {
  SQUARE: 'RATIO_1_1',
  PORTRAIT: 'RATIO_4_5',
  WIDE: 'RATIO_16_9',
} as const;
export const MEDIA_CAROUSEL_GAP = spacing.md;
const DEFAULT_ITEM_WIDTH = 150;
const WIDE_ITEM_FRACTION = 0.92;

export interface MediaCarouselItem extends RichTextNode {
  mediaSrc?: string | null;
  mediaCoverSrc?: string | null;
  imageSrc?: string | null;
  link?: RichTextNode | null;
}

// Web #17868: lexical/post/nodes/mediaCarousel/utils/migrateMediaCarouselItem.ts:20-54.
export function normalizeMediaCarouselItem(
  item: MediaCarouselItem,
): MediaCarouselItem {
  const next: MediaCarouselItem = omit(item, ['unit']);
  for (const [canonical, legacy] of [
    ['mediaSrc', 'src'],
    ['mediaCoverSrc', 'imageSrc'],
    ['productMediaId', 'srcProductId'],
    ['mediaWidth', 'baseWidth'],
    ['mediaHeight', 'baseHeight'],
  ] as const) {
    const value = item[canonical] ?? item[legacy];
    if (value !== undefined) Object.assign(next, { [canonical]: value });
    delete next[legacy];
  }
  return next;
}

// Web origin/release: apps/web-common/utils/moduleType.ts:232-246.
export function mediaCarouselAspectRatio(value: unknown) {
  const size = typeof value === 'string' ? value : MEDIA_CAROUSEL_RATIO.SQUARE;
  const ratio = size
    .replace(/^RATIO_(\d+)_(\d+)(?:_.*)?$/, '$1/$2')
    .replace(':', '/');
  if (!/^\s*\d+(?:\.\d+)?\s*(?:\/\s*\d+(?:\.\d+)?\s*)?$/.test(ratio))
    return 16 / 9;
  const [width, height = 1] = ratio.split('/').map(Number);
  return width > 0 && height > 0 ? width / height : 16 / 9;
}

// Web origin/release: apps/web-common/components-ui/lexical/post/nodes/mediaCarousel/
// hooks/useCarouselItemWidth.ts:22-39; view/PostMediaCarouselServerView.tsx:25-31.
export function mediaCarouselItemWidth(
  node: RichTextNode,
  count: number,
  width: number,
) {
  if (node.overrideCarousel === true && count === 1) return width;
  if (node.overrideCarousel === true && count === 2)
    return Math.max(0, (width - MEDIA_CAROUSEL_GAP) / 2);
  if (node.aspectRatio === MEDIA_CAROUSEL_RATIO.WIDE)
    return width * WIDE_ITEM_FRACTION;
  return DEFAULT_ITEM_WIDTH;
}

// Web origin/release: apps/web-common/components-ui/lexical/utils/dom/
// buildDecoratorDimStyles.ts:11-20; nodes/utilities/getPositionedNodeClassName.ts:16-37.
export function mediaCarouselContainerStyle(node: RichTextNode): ViewStyle {
  const alignSelf = rteNodeAlignSelf(node) ?? 'center';
  // Native preserves legacy float alignment without wrapping neighbouring text.
  return {
    width: resolveCssDimension(node.width, '100%'),
    maxWidth: '100%',
    alignSelf,
  };
}
