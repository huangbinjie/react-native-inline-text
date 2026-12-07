/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Legacy media and structure wire-field helpers owned by external nodes.
 */
/**
 * editor/media — 媒体数据解析和类型守卫。
 *
 * 从 RichTextNode 中提取图片/视频的 URI、尺寸等信息。
 * 被 view、edit、serialization 三层共用。
 *
 * Source-of-truth 在此文件。
 */
import type { ResolvedMediaData, RichTextNode } from '../../editor/types';
import {
  firstFiniteNumber,
  firstNonEmptyString,
  isRecord,
} from '../../editor/utils/common';
import { resolveRteNodePosition } from '../shared/rteNodePosition';
import {
  mediaBannerDimensions,
  mediaBannerResizeMode,
} from '../structure/media/mediaBannerRendering';

// Web #17868: lexical/nodes/media/utils/mapLegacyMediaFields.ts:25-37.
export const MEDIA_COVER_FIELDS = [
  'mediaCoverSrc',
  'mediaImageSrc',
  'imageSrc',
] as const;
export const PRODUCT_MEDIA_ID_FIELDS = [
  'productMediaId',
  'mediaSrcId',
  'srcId',
] as const;
export const MEDIA_FIELD_ALIASES = [
  ['mediaSrc', 'src'],
  MEDIA_COVER_FIELDS,
  ['mediaWidth', 'baseWidth'],
  ['mediaHeight', 'baseHeight'],
  PRODUCT_MEDIA_ID_FIELDS,
] as const;

export function presentMediaField(
  node: RichTextNode,
  fields: readonly string[],
) {
  return fields.find(field =>
    Object.prototype.hasOwnProperty.call(node, field),
  );
}

export function readStoredMediaSrc(node: RichTextNode) {
  const field = presentMediaField(node, ['mediaSrc', 'src']);
  const value = field ? node[field] : undefined;
  return typeof value === 'string' ? value : '';
}

export function extractMediaData(node: RichTextNode): ResolvedMediaData {
  const source = isRecord(node.source) ? node.source : undefined;
  const media = isRecord(node.media) ? node.media : undefined;
  const file = isRecord(node.file) ? node.file : undefined;
  const metadata = isRecord(node.metadata) ? node.metadata : undefined;
  const poster = isRecord(node.poster) ? node.poster : undefined;
  const hasOwn = (key: string) =>
    Object.prototype.hasOwnProperty.call(node, key);
  const mediaSrc = hasOwn('mediaSrc') ? node.mediaSrc : node.src;
  const coverField = presentMediaField(node, MEDIA_COVER_FIELDS);
  const mediaHeight = hasOwn('mediaHeight')
    ? node.mediaHeight
    : node.baseHeight;
  const mediaWidth = hasOwn('mediaWidth') ? node.mediaWidth : node.baseWidth;

  // KAT-12153: a present standardized field wins, including an intentional
  // empty value — 显式空 mediaSrc 必须保持 uri 为空，禁止回落 legacy 链
  // （与 PromotionalBannerView 的 imageSrc 判定同口径）。
  const uri = hasOwn('mediaSrc')
    ? firstNonEmptyString(mediaSrc)
    : firstNonEmptyString(
        node.src,
        source?.src,
        source?.url,
        media?.src,
        media?.url,
        file?.src,
        file?.url,
        metadata?.src,
        metadata?.url,
        node.url,
        node.href,
      );

  return {
    altText: firstNonEmptyString(
      node.altText,
      node.alt,
      node.caption,
      node.title,
    ),
    height: hasOwn('mediaHeight')
      ? firstFiniteNumber(mediaHeight)
      : firstFiniteNumber(
          node.baseHeight,
          node.height,
          source?.height,
          media?.height,
          file?.height,
          metadata?.height,
        ),
    mediaType: firstNonEmptyString(
      node.mediaType,
      source?.mediaType,
      media?.mediaType,
      file?.type,
      node.type,
    ),
    poster:
      coverField && coverField !== 'imageSrc'
        ? firstNonEmptyString(node[coverField])
        : firstNonEmptyString(
            node.imageSrc,
            node.previewImage,
            node.thumbnail,
            poster?.src,
            poster?.url,
            metadata?.thumbnail,
          ),
    title: firstNonEmptyString(
      node.title,
      node.caption,
      node.altText,
      node.alt,
    ),
    uri,
    width: hasOwn('mediaWidth')
      ? firstFiniteNumber(mediaWidth)
      : firstFiniteNumber(
          node.baseWidth,
          node.width,
          source?.width,
          media?.width,
          file?.width,
          metadata?.width,
        ),
  };
}

/** Write both media field sets while the released Web reader still uses legacy keys. */
export function normalizeMediaNode(node: RichTextNode): RichTextNode {
  const next = { ...node };
  for (const fields of MEDIA_FIELD_ALIASES) {
    const source = presentMediaField(node, fields);
    const [canonical, ...legacyFields] = fields;
    // Web release: PostMediaNode.tsx:413–425 and PostMediaServerView.tsx:17–19,41–42.
    // Keep canonical values authoritative even when they explicitly clear a field.
    const releaseField = legacyFields.at(-1)!;
    if (source) {
      Object.assign(next, {
        [canonical]: node[source],
        [releaseField]: node[source],
      });
    }
    for (const field of legacyFields.slice(0, -1)) delete next[field];
  }
  return {
    ...next,
    ...mediaBannerDimensions(node),
    position: resolveRteNodePosition(node),
    mediaFit: mediaBannerResizeMode(node) === 'contain' ? 'fit' : 'fill',
    version: Math.max(node.version || 1, 2),
  };
}
