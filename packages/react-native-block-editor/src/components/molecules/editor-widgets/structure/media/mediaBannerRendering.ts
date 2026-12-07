/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Web media node display compatibility without mutating wire data.
 */
import { isNumber, isString } from 'es-toolkit';

import { resolveResizeLength } from "../../../editor/core/selection-menu/resizeDimensions";
import type { RichTextNode } from "../../../editor/types";

import { MEDIA_TYPE } from '../../media/types';
import { rteNodeAlignSelf } from '../../shared/rteNodePosition';

const PERCENT = 100;
const MIN_LEGACY_PERCENT = 10;
export const MEDIA_DIMENSION_UNIT = {
  PERCENT: 'PERCENT',
  PIXEL: 'PIXEL',
} as const;
export const MEDIA_BANNER_PLACEHOLDER_HEIGHT = 100;

function dimension(value: unknown) {
  if (isNumber(value)) return `${value}px`;
  return isString(value) ? value : '100%';
}

function positive(value: number): number | undefined {
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function mediaAspectRatio(width: unknown, height: unknown) {
  const baseWidth = isNumber(width) && positive(width);
  const baseHeight = isNumber(height) && positive(height);
  return baseWidth && baseHeight ? baseHeight / baseWidth : undefined;
}

// Web origin/release: apps/web-common/components-ui/lexical/nodes/utilities/
// migrateV1Dimensions.ts:35-91. Migration is a display projection only.
export function mediaBannerDimensions(node: RichTextNode) {
  let width = dimension(node.width);
  let height = dimension(node.height);
  if ((node.version || 1) === 1) {
    if (width.endsWith('px')) width = '100%';
    if (height.endsWith('px')) height = '100%';
    if (width.endsWith('%') && height.endsWith('%')) {
      const w = Number.parseFloat(width);
      const h = Number.parseFloat(height);
      const overflow = Math.max(0, w - PERCENT, h - PERCENT);
      if (Number.isFinite(overflow) && overflow > 0) {
        width = `${Math.max(MIN_LEGACY_PERCENT, w - overflow)}%`;
        height = `${Math.max(MIN_LEGACY_PERCENT, h - overflow)}%`;
      }
    }
  }
  return { width, height };
}

// Web origin/release: apps/web-common/components-ui/lexical/nodes/media/view/
// MediaServerView.tsx:52-79; media/utils/migrateLegacyMediaFit.ts:9-16.
export function mediaBannerType(node: RichTextNode) {
  return node.mediaType === MEDIA_TYPE.VIDEO
    ? MEDIA_TYPE.VIDEO
    : MEDIA_TYPE.IMAGE;
}

export function mediaBannerResizeMode(node: RichTextNode) {
  if (!node.mediaFit)
    return mediaBannerType(node) === MEDIA_TYPE.IMAGE ? 'contain' : 'cover';
  return node.mediaFit === 'fit' || node.mediaFit === 'contain'
    ? 'contain'
    : 'cover';
}

export function mediaBannerAlignment(node: RichTextNode) {
  return rteNodeAlignSelf(node) ?? 'center';
}

export function mediaBannerSize(node: RichTextNode, containerWidth: number) {
  const available = positive(containerWidth) ?? 0;
  const stored = mediaBannerDimensions(node);
  const resolvedWidth = resolveResizeLength(stored.width, available);
  const width = Math.min(available, resolvedWidth ?? available);
  const has = (key: string) => Object.prototype.hasOwnProperty.call(node, key);
  const ratio = mediaAspectRatio(
    has('mediaWidth') ? node.mediaWidth : node.baseWidth,
    has('mediaHeight') ? node.mediaHeight : node.baseHeight,
  );

  // Web origin/release: apps/web-common/components-ui/lexical/nodes/hooks/
  // useDecoratorNodeContainerDimensions.ts:48-84; media/view/MediaView.tsx:67-89.
  // Both percentages use the constraining parent's width, never the image width.
  const heightBasis =
    stored.width.endsWith('%') && resolvedWidth && ratio
      ? available * ratio
      : undefined;
  const height = resolveResizeLength(stored.height, heightBasis);
  if (
    height &&
    (stored.height.endsWith('%') || node.unit === MEDIA_DIMENSION_UNIT.PIXEL)
  )
    return { width, height };

  // Legacy px heights cap the natural height. Missing metadata uses the placeholder.
  const naturalHeight = ratio ? width * ratio : MEDIA_BANNER_PLACEHOLDER_HEIGHT;
  return { width, height: Math.min(naturalHeight, height ?? naturalHeight) };
}
