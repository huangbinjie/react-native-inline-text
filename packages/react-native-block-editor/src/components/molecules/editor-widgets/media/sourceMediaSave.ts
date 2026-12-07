/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Upload media owned by opaque read-only widget source trees.
 */
import type { RichTextNode } from '../../editor/types';
import type { RteUploadedMedia } from './RteMediaUploadProvider';
import { decodeImage, decodeVideo, encodeImage } from './mediaSerialization';
import type { EditorVideoBlockData } from './types';

const mediaKind = (node: RichTextNode) => {
  if (
    node.type === 'video' ||
    node.type === 'media-video' ||
    (node.type === 'media' && node.mediaType === 'VIDEO')
  )
    return 'video';
  if (
    node.type === 'image' ||
    node.type === 'media-image' ||
    (node.type === 'media' && node.mediaType === 'IMAGE')
  )
    return 'image';
  return undefined;
};
const key = (uri: string, video: boolean) => JSON.stringify([uri, video]);

export function collectSourceMedia(
  node: RichTextNode,
): { uri: string; video: boolean }[] {
  const found = new Map<string, { uri: string; video: boolean }>();
  const visit = (current: RichTextNode) => {
    const kind = mediaKind(current);
    if (kind) {
      const media =
        kind === 'video' ? decodeVideo(current) : decodeImage(current);
      if (media.url && !/^https?:\/\//i.test(media.url))
        found.set(key(media.url, kind === 'video'), {
          uri: media.url,
          video: kind === 'video',
        });
    }
    current.children?.forEach(visit);
  };
  visit(node);
  return [...found.values()];
}

export function applySourceMedia(
  node: RichTextNode,
  uploaded: ReadonlyMap<string, RteUploadedMedia>,
  encodeVideo: (data: EditorVideoBlockData) => RichTextNode,
): RichTextNode {
  const kind = mediaKind(node);
  if (kind) {
    const data = kind === 'video' ? decodeVideo(node) : decodeImage(node);
    const result = uploaded.get(key(data.url, kind === 'video'));
    if (result) {
      const next = {
        ...data,
        url: result.url,
        baseWidth: result.width,
        baseHeight: result.height,
      };
      return kind === 'video' ? encodeVideo(next) : encodeImage(next);
    }
  }
  if (!node.children) return node;
  const children = node.children.map(child =>
    applySourceMedia(child, uploaded, encodeVideo),
  );
  return children.every((child, i) => child === node.children![i])
    ? node
    : { ...node, children };
}

export const sourceMediaKey = key;
