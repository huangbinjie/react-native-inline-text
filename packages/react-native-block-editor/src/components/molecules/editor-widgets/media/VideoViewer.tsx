/**
 * VideoViewer — 视频节点只读渲染器。
 *
 * 暂时回退到 react-native-video 的原生系统播放控件（controls），不接入公共
 * AppVideoPlayer 封装；公共模块保留备用，后续可原地切回。
 * 原生播放器避免了 WebView 的长按选中、file:// 权限等问题。
 *
 * @author Bin Huang
 * @date 2026-11-06
 * @description Editor media viewer backed by the native system video player.
 */
import React, { useCallback, useRef, useState } from 'react';
import {
  type StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import Video, { type VideoRef } from 'react-native-video';

import { PlayCircleFillIcon } from "../../../atoms/icons/PlayCircleFillIcon";
import type { ResolvedMediaData } from "../../editor/types";
import { colors } from "../../../../themes/appTheme";
import { radius } from "../../../../themes/designTheme";

/** 16:9 fallback for videos without intrinsic dimensions. */
const FALLBACK_VIDEO_ASPECT_RATIO = 0.56;
/** Lower bound so short/unknown clips stay tappable in the editor canvas. */
const MIN_VIDEO_VIEWER_HEIGHT = 180;

interface VideoViewerProps {
  style?: StyleProp<ViewStyle>;
  posterSlot?: React.ReactNode;
  /** Allow manually playing a render-only editor preview. */
  previewPlayback?: boolean;
  contentWidth: number;
  displayHeight?: number;
  resizeMode?: 'contain' | 'cover';
  /** 编辑器画布只展示视频，不启用原生播放控制。 */
  isEditing?: boolean;
  /** 原生 repeat；沿用旧系统播放器默认循环，对齐 web 的 node.loop。 */
  loop?: boolean;
  media: ResolvedMediaData;
}

export function VideoViewer({
  contentWidth,
  displayHeight,
  resizeMode = 'contain',
  isEditing = false,
  loop = true,
  media,
  style,
  posterSlot,
  previewPlayback = false,
}: VideoViewerProps) {
  const videoRef = useRef<VideoRef>(null);
  const [paused, setPaused] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const controlsEnabled = !isEditing || previewPlayback;

  const handlePlaybackStateChanged = useCallback(
    (data: { isPlaying: boolean }) => {
      if (data.isPlaying) {
        setHasStarted(true);
      }
      setPaused(!data.isPlaying);
    },
    [],
  );

  const aspectRatio =
    media.width && media.height && media.width > 0
      ? media.height / media.width
      : FALLBACK_VIDEO_ASPECT_RATIO;
  const videoHeight =
    displayHeight ??
    Math.max(Math.round(contentWidth * aspectRatio), MIN_VIDEO_VIEWER_HEIGHT);

  return (
    <View style={[styles.container, { width: contentWidth }, style]}>
      <View
        style={[styles.videoContainer, { height: videoHeight }]}
        testID="video-container"
      >
        <Video
          ref={videoRef}
          controls={controlsEnabled}
          onReadyForDisplay={() => setHasFrame(true)}
          onError={() => {
            setHasFrame(false);
            setHasStarted(false);
            setPaused(true);
          }}
          onPlaybackStateChanged={handlePlaybackStateChanged}
          paused={paused}
          repeat={loop}
          resizeMode={resizeMode}
          source={{ uri: media.uri }}
          style={styles.video}
        />
        {posterSlot ? (
          <View
            testID="video-poster-overlay"
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: hasFrame ? 0 : 1 }]}
          >
            {posterSlot}
          </View>
        ) : null}
        {controlsEnabled && !hasStarted ? (
          <View pointerEvents="box-none" style={styles.playOverlay}>
            <TouchableOpacity
              accessibilityLabel="Play video"
              accessibilityRole="button"
              activeOpacity={0.8}
              onPress={() => {
                setHasStarted(true);
                setPaused(false);
              }}
              style={styles.playButton}
              testID="video-playback-button"
            >
              <PlayCircleFillIcon
                color={colors.white.a100}
                size={64}
                style={styles.playIcon}
              />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.shades[100],
    backgroundColor: colors.black.a100,
  },
  videoContainer: {
    position: 'relative',
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  playIcon: {
    elevation: 4,
    shadowColor: colors.black.a100,
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
  },
});
