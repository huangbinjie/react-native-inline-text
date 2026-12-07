/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Render the generic media fallback and preserve its original source node.
 */
import React from 'react';
import { View } from 'react-native';

import {
  createRteWidgetDefinition,
  useRteWidget,
} from "../../../editor/runtime";
import { richTextStyles } from "../../../editor/styles";

import { MEDIA_TYPE } from '../../media/types';
import { MediaBannerView } from './MediaBannerView';
import { mediaBannerAlignment } from './mediaBannerRendering';

export const MediaBannerWidget = () => {
  const { node, contentWidth, isLast, mode } = useRteWidget();
  if (!node.src) return null;
  return (
    <View
      style={[
        { alignSelf: mediaBannerAlignment(node) },
        !isLast ? richTextStyles.blockSpacing : null,
      ]}
    >
      <MediaBannerView
        node={node}
        contentWidth={contentWidth}
        isEditing={mode === 'edit'}
      />
    </View>
  );
};

// IMAGE/VIDEO retain their existing edit menus and codecs. Other JSON media
// types normalize to IMAGE, matching MediaServerView.tsx:52-55 (origin/release).
export const mediaBannerWidgetDefinition = createRteWidgetDefinition({
  key: 'media-banner',
  wireType: 'media',
  matches: node =>
    node.type === 'media' &&
    node.mediaType !== MEDIA_TYPE.IMAGE &&
    node.mediaType !== MEDIA_TYPE.VIDEO,
  component: MediaBannerWidget,
});
