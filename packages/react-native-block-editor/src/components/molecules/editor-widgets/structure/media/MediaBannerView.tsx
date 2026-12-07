/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Single image/video projection shared by native media read and edit views.
 */
import React, { useContext } from 'react';
import { View, type ViewProps } from 'react-native';

import { AppImage } from "../../../../atoms/ui/AppImage";
import { VideoViewer } from "../../media/VideoViewer";
import type { RichTextNode } from "../../../editor/types";

import { extractMediaData, readStoredMediaSrc } from '../../media/mediaData';
import { MEDIA_TYPE } from '../../media/types';
import { VideoPosterContext } from '../../media/videoPosterContext';
import {
  mediaBannerResizeMode,
  mediaBannerSize,
  mediaBannerType,
} from './mediaBannerRendering';

interface MediaBannerViewProps extends ViewProps {
  node: RichTextNode;
  contentWidth: number;
  isEditing?: boolean;
}

export const MediaBannerView = ({
  node,
  contentWidth,
  isEditing = false,
  style,
  ...restProps
}: MediaBannerViewProps) => {
  const getPreviewPoster = useContext(VideoPosterContext);
  const src = readStoredMediaSrc(node);
  if (!src) return null;
  const { width, height } = mediaBannerSize(node, contentWidth);
  const type = mediaBannerType(node);
  const resizeMode = mediaBannerResizeMode(node);
  const alt = node.altText ?? '';
  // Web #17868: lexical/post/nodes/media/view/PostMediaReadView.tsx:119-124.
  const poster =
    type === MEDIA_TYPE.VIDEO
      ? extractMediaData(node).poster || getPreviewPoster?.(src)
      : undefined;

  // Web PostMediaReadView.tsx:119-130 passes node.loop; default is false.
  const videoPlayer = src.trim() ? (
    <VideoViewer
      key={src}
      contentWidth={width}
      displayHeight={height}
      resizeMode={resizeMode}
      isEditing={isEditing}
      previewPlayback
      loop={node.loop === true}
      style={{ borderRadius: 0, borderWidth: 0 }}
      posterSlot={
        <View testID="media-banner-video-poster">
          <AppImage
            key={poster ?? src}
            source={poster ? { uri: poster } : undefined}
            width={width}
            height={height}
            resizeMode={resizeMode}
          />
        </View>
      }
      media={{
        uri: src,
        altText: alt,
        title: '',
        mediaType: type,
        poster: '',
        width,
        height,
      }}
    />
  ) : null;

  // Web origin/release: apps/web-common/components-ui/lexical/nodes/media/view/
  // MediaServerView.tsx:116-145; MediaView.tsx:99-116. No caption/title/card shell.
  // Native retains its inline player and manual playback rather than DOM/SDK
  // viewport autoplay. A single media node stays mounted for RTE measurement.
  return (
    <View
      nativeID={node.id ?? undefined}
      testID="media-banner-content"
      style={[{ width, height, overflow: 'hidden' }, style]}
      {...restProps}
    >
      {type === MEDIA_TYPE.VIDEO ? (
        videoPlayer
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={alt}>
          <AppImage
            key={src}
            source={{ uri: src }}
            width={width}
            height={height}
            resizeMode={resizeMode}
          />
        </View>
      )}
    </View>
  );
};
