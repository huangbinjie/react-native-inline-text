/**
 * MediaViewer — 媒体节点只读渲染器。
 *
 * Rendering lives in structure/media; keep this public entry for existing consumers.
 */
import React from 'react';
import { View } from 'react-native';

import {
  extractMediaData,
  readStoredMediaSrc,
} from "./mediaData";
import { richTextStyles } from "../../editor/styles";
import type { RichTextNode } from "../../editor/types";

import { MediaBannerView } from '../structure/media/MediaBannerView';
import { mediaBannerAlignment } from '../structure/media/mediaBannerRendering';

interface MediaViewerProps {
  contentWidth: number;
  isLast: boolean;
  node: RichTextNode;
}

export function MediaViewer({ contentWidth, isLast, node }: MediaViewerProps) {
  const projected =
    node.type === 'media'
      ? node
      : {
          ...node,
          src: extractMediaData(node).uri,
          mediaType: node.type === 'media-video' ? 'VIDEO' : 'IMAGE',
        };
  if (!readStoredMediaSrc(projected)) return null;
  return (
    <View
      style={[
        { alignSelf: mediaBannerAlignment(projected) },
        !isLast ? richTextStyles.blockSpacing : null,
      ]}
    >
      <MediaBannerView node={projected} contentWidth={contentWidth} />
    </View>
  );
}
