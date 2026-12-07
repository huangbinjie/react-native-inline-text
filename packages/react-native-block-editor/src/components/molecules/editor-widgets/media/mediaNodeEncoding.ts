/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Image and video wire encoding owned by the media node set.
 */
import { isNumber, isString } from 'es-toolkit';

import type { RichTextNode } from '../../editor/types';
import {
  MEDIA_DIMENSION_UNIT,
  mediaBannerDimensions,
} from '../structure/media/mediaBannerRendering';
import {
  MEDIA_COVER_FIELDS,
  PRODUCT_MEDIA_ID_FIELDS,
  presentMediaField,
} from './mediaData';
import type { EditorImageBlock, EditorVideoBlock } from './types';

function hasOwn(source: object, key: string) {
  return Object.prototype.hasOwnProperty.call(source, key);
}

/**
 * Canonical wire field wins whenever its key is present (a non-string value
 * there must NOT fall through to the legacy alias); the legacy alias is only
 * read when the canonical key is absent. Non-string results are dropped.
 */
function aliasString(node: RichTextNode, fields: readonly string[]) {
  const field = presentMediaField(node, fields);
  const value = field ? node[field] : undefined;
  return isString(value) ? value : undefined;
}

export function buildMediaNode(
  block: EditorImageBlock | EditorVideoBlock,
): RichTextNode {
  const data = block.data;
  const sourceNode = { ...(data.sourceNode ?? {}) };
  const mediaSrcId = aliasString(sourceNode, PRODUCT_MEDIA_ID_FIELDS);
  const sourceMediaSrc = hasOwn(sourceNode, 'mediaSrc')
    ? sourceNode.mediaSrc
    : sourceNode.src;
  const sourceMediaImageSrc = aliasString(sourceNode, MEDIA_COVER_FIELDS);
  // KAT-12153: old aliases are read above, then removed from edited output.
  // Untouched source nodes still take the lossless fast path in mediaSerialization.
  for (const key of [
    'srcId',
    'src',
    'imageSrc',
    'baseWidth',
    'baseHeight',
    'unit',
  ]) {
    delete sourceNode[key];
  }
  // Web 端要求 height/width 为字符串（"100%"、"600px" 等），
  // 纯数字会导致 endsWith('%') / endsWith('px') 判断全部跳过。
  const normalizeDimension = (
    value: number | string | undefined,
    fallback: string,
  ): string => {
    if (value == null) return fallback;
    if (isString(value)) return value;
    // Web: apps/web-common/components-ui/lexical/nodes/utilities/
    // addResizableNodeStyles.ts:83-98.
    // Explicit numeric display dimensions are pixels; preserve their size.
    return `${value}px`;
  };
  const dimensions =
    data.sourceNode && (data.sourceNode.version || 1) === 1
      ? mediaBannerDimensions({ width: data.width, height: data.height })
      : {
          width: normalizeDimension(data.width, '100%'),
          height: normalizeDimension(data.height, '100%'),
        };
  // Web MediaNode.tsx:288–324 uses v1 left/right for float and migrates sizes.
  // Persist edited media in the newer format so all five positions round-trip.
  const version = Math.max(2, data.sourceNode?.version ?? 2);
  const unit = (() => {
    if (dimensions.width.endsWith('%')) return MEDIA_DIMENSION_UNIT.PERCENT;
    if (isNumber(data.width) && isNumber(data.height))
      return MEDIA_DIMENSION_UNIT.PIXEL;
    return data.sourceNode?.unit === MEDIA_DIMENSION_UNIT.PIXEL
      ? MEDIA_DIMENSION_UNIT.PIXEL
      : undefined;
  })();

  if (block.widgetKey === 'image') {
    return {
      ...sourceNode,
      altText: data.caption,
      baseHeight: data.baseHeight,
      baseWidth: data.baseWidth,
      caption: data.caption,
      ...dimensions,
      // KAT-12153: dual-write during the Web reader rollout. Remove these
      // deprecated aliases only after the new Web reader is deployed.
      imageSrc: data.url,
      mediaCoverSrc: data.url,
      productMediaId: mediaSrcId,
      mediaHeight: data.baseHeight,
      mediaImageSrc: data.url,
      mediaSrc: data.url,
      mediaSrcId,
      mediaWidth: data.baseWidth,
      mediaFit: data.mediaFit ?? 'fill',
      mediaType: 'IMAGE',
      position: data.position,
      srcId: mediaSrcId,
      src: data.url,
      title: data.caption,
      type: 'media',
      unit,
      version,
    };
  }

  // Resizing retains the stored cover. Replacing the source clears its old cover.
  const videoPoster =
    sourceMediaSrc === data.url && sourceMediaImageSrc?.trim()
      ? sourceMediaImageSrc
      : '';
  const videoBaseHeight = data.baseHeight ?? 720;
  const videoBaseWidth = data.baseWidth ?? 1280;

  return {
    ...sourceNode,
    altText: data.caption,
    caption: data.caption,
    baseHeight: videoBaseHeight,
    baseWidth: videoBaseWidth,
    ...dimensions,
    // KAT-12153: dual-write legacy aliases until Web reads the standardized fields.
    imageSrc: videoPoster,
    mediaCoverSrc: videoPoster,
    productMediaId: mediaSrcId,
    mediaHeight: videoBaseHeight,
    mediaImageSrc: videoPoster,
    mediaSrc: data.url,
    mediaSrcId,
    mediaWidth: videoBaseWidth,
    mediaFit: data.mediaFit ?? 'fill',
    mediaType: 'VIDEO',
    position: data.position,
    srcId: mediaSrcId,
    src: data.url,
    title: data.caption,
    type: 'media',
    unit,
    version,
  };
}
