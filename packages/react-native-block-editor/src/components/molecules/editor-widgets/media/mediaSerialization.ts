/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Decode and encode image/video nodes while preserving untouched source data.
 */
import { isEqual, isNumber, isString } from 'es-toolkit';

import {
  MEDIA_FIELD_ALIASES,
  extractMediaData,
  presentMediaField,
} from "./mediaData";
import type { RichTextNode } from "../../editor/types";

import { resolveRteNodePosition } from '../shared/rteNodePosition';
import { createImageBlock, createVideoBlock } from './mediaBlockFactory';
import { buildMediaNode } from './mediaNodeEncoding';
import {
  type EditorImageBlockData,
  type EditorVideoBlockData,
  MEDIA_POSITION,
} from './types';

function optionalNumber(value: unknown) {
  if (isNumber(value) && Number.isFinite(value)) return value;
  if (isString(value)) {
    const number = Number.parseFloat(value);
    return Number.isFinite(number) ? number : undefined;
  }
  return undefined;
}
export const IMAGE_WIRE_TYPES = ['media-image', 'image', 'media'] as const;

export function matchesImageNode(node: RichTextNode): boolean {
  return (
    node.type === 'image' ||
    node.type === 'media-image' ||
    (node.type === 'media' && node.mediaType === 'IMAGE')
  );
}

export function readMediaPosition(node: RichTextNode) {
  // The editor derives an unset alignment from the current width as the user resizes.
  if (!node.position) return undefined;
  const stored = resolveRteNodePosition(node);
  return Object.values(MEDIA_POSITION).find(position => position === stored);
}

function properties(node: RichTextNode) {
  return {
    sourceNode: node,
    baseHeight: optionalNumber(
      Object.prototype.hasOwnProperty.call(node, 'mediaHeight')
        ? node.mediaHeight
        : node.baseHeight,
    ),
    baseWidth: optionalNumber(
      Object.prototype.hasOwnProperty.call(node, 'mediaWidth')
        ? node.mediaWidth
        : node.baseWidth,
    ),
    height: node.height,
    width: node.width,
    mediaFit: node.mediaFit,
    position: readMediaPosition(node),
  };
}

function hasMismatchedMediaAliases(node: RichTextNode) {
  return MEDIA_FIELD_ALIASES.some(fields => {
    const source = presentMediaField(node, fields);
    return (
      source &&
      fields.some(
        field =>
          Object.prototype.hasOwnProperty.call(node, field) &&
          !isEqual(node[field], node[source]),
      )
    );
  });
}
export const decodeImage = (node: RichTextNode) => {
  const media = extractMediaData(node);
  return createImageBlock(
    media.uri,
    media.title || media.altText || 'Image block',
    properties(node),
  ).data;
};
export const encodeImage = (data: EditorImageBlockData) => {
  if (
    data.sourceNode &&
    !hasMismatchedMediaAliases(data.sourceNode) &&
    isEqual(data, decodeImage(data.sourceNode))
  ) {
    return data.sourceNode;
  }
  return buildMediaNode({
    id: 'image',
    widgetKey: 'image',
    dirty: true,
    data,
  });
};

export const decodeVideo = (node: RichTextNode) => {
  const media = extractMediaData(node);
  return createVideoBlock(
    media.uri,
    media.title || media.altText || 'Video block',
    properties(node),
  ).data;
};
export const encodeVideo = (data: EditorVideoBlockData) => {
  if (
    data.sourceNode &&
    !hasMismatchedMediaAliases(data.sourceNode) &&
    isEqual(data, decodeVideo(data.sourceNode))
  ) {
    return data.sourceNode;
  }
  return buildMediaNode({
    id: 'video',
    widgetKey: 'video',
    dirty: true,
    data,
  });
};
