/**
 * @author 黄斌杰
 * @date 2026-11-20
 * @description Declares media sizing bases and maps normalized resize values.
 */
import type { WidgetResize } from '../../editor/runtime';
import {
  mediaAspectRatio,
  mediaBannerAlignment,
  mediaBannerSize,
} from '../structure/media/mediaBannerRendering';
import { readStoredMediaSrc } from './mediaData';
import { type EditorImageBlockData, MEDIA_POSITION } from './types';

export const mediaResize: WidgetResize<EditorImageBlockData> = {
  alignment: {
    getPosition: data => data.position ?? MEDIA_POSITION.LEFT,
    applyPosition: (data, position) => ({ ...data, position }),
  },
  getLayout(node, contentWidth) {
    if (!readStoredMediaSrc(node)) return;
    return {
      ...mediaBannerSize(node, contentWidth),
      alignSelf: mediaBannerAlignment(node),
    };
  },
  // Web origin/release: lexical/nodes/utilities/resize/LexicalResizeHandles.tsx:461–529.
  getSizeBasis({ baseWidth, baseHeight }, contentWidth) {
    const ratio = mediaAspectRatio(baseWidth, baseHeight);
    return ratio ? { width: contentWidth, height: contentWidth * ratio } : {};
  },
  applySize(data, { width, height }) {
    const { sourceNode } = data;
    return {
      ...data,
      // These are new dimensions. Avoid applying v1 size migration to them.
      sourceNode:
        sourceNode && (sourceNode.version || 1) === 1
          ? { ...sourceNode, version: 2 }
          : sourceNode,
      width,
      height,
    };
  },
};
