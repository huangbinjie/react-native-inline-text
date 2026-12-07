/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Carousel draft and saved item conversion.
 */
import type { RichTextNode } from "../../../editor/types";

import { generateId } from '../../../editor/utils/random';
import { MEDIA_POSITION, MEDIA_TYPE } from '../../media/types';
import type { RteInsertAsset } from '../../media/usePickRteMedia';
import { CAROUSEL_LINK_ACTION } from './carouselLink';
import {
  MEDIA_CAROUSEL_RATIO,
  type MediaCarouselItem,
  normalizeMediaCarouselItem,
} from './mediaCarouselRendering';

export interface CarouselDraftAsset extends RteInsertAsset {
  original?: MediaCarouselItem;
  link?: RichTextNode | null;
}

export function carouselAssetKey({ productMediaId, src }: RteInsertAsset) {
  return JSON.stringify([productMediaId ?? '', src]);
}

const legacyItemIds = new WeakMap<MediaCarouselItem, string>();

export function getCarouselItemId(item: MediaCarouselItem): string {
  if (item.id) return item.id;
  const existing = legacyItemIds.get(item);
  if (existing) return existing;
  const id = generateId();
  legacyItemIds.set(item, id);
  return id;
}

export function readCarouselItemDraft(
  original: MediaCarouselItem,
): CarouselDraftAsset {
  const item = normalizeMediaCarouselItem(original);
  return {
    id: getCarouselItemId(original),
    src: item.mediaCoverSrc || item.mediaSrc || '',
    mediaSrc: item.mediaSrc ?? undefined,
    mediaType:
      item.mediaType === MEDIA_TYPE.VIDEO ? MEDIA_TYPE.VIDEO : MEDIA_TYPE.IMAGE,
    productMediaId:
      typeof item.productMediaId === 'string'
        ? item.productMediaId || undefined
        : undefined,
    altText: item.altText ?? undefined,
    link: original.link,
    original,
  };
}

export function readCarouselDraft(node?: RichTextNode): CarouselDraftAsset[] {
  return ((node?.media ?? []) as MediaCarouselItem[]).map(
    readCarouselItemDraft,
  );
}

export function writeCarouselItemDraft(
  asset: CarouselDraftAsset,
): MediaCarouselItem {
  const original = asset.original;
  if (original) {
    const next = {
      ...original,
      ...(asset.altText !== (original.altText ?? undefined) && {
        altText: asset.altText,
      }),
      ...(asset.link !== original.link && { link: asset.link }),
    };
    if (!next.id) legacyItemIds.set(next, asset.id);
    return next;
  }
  return {
    id: generateId(),
    mediaType: asset.mediaType,
    mediaSrc: asset.mediaSrc ?? asset.src,
    mediaCoverSrc: asset.src,
    productMediaId: asset.productMediaId,
    mediaWidth: asset.width ?? 0,
    mediaHeight: asset.height ?? 0,
    altText: asset.altText,
    width: '100%',
    height: '100%',
    link: asset.link ?? { action: CAROUSEL_LINK_ACTION.NONE },
  };
}

export function createCarouselDraftNode(
  assets: CarouselDraftAsset[],
): RichTextNode {
  return {
    type: 'media-carousel',
    version: 1,
    position: MEDIA_POSITION.CENTER,
    width: '100%',
    height: '',
    aspectRatio: MEDIA_CAROUSEL_RATIO.WIDE,
    overrideCarousel: assets.length <= 2,
    media: assets.map(writeCarouselItemDraft),
  };
}
