/**
 * VideoWidget — 编辑器中的视频 Widget。
 *
 * 视频预览直接渲染；选中、焦点交接与角标由外层 RteSelectionFrame 管理。
 *
 * ## 视频渲染
 * 复用 `editor-widgets/media/VideoViewer` 渲染视频缩略图。
 * 视频 `ResolvedMediaData` 由 `structure/media/MediaBannerView` 从节点构建。
 *
 * ## 依赖关系
 * - `./VideoViewer` — 内联 react-native-video 原生系统播放控件（暂时回退，未接入公共 `molecules/video/`）
 * - `../structure/media/mediaBannerRendering` — 尺寸与对齐的展示兼容
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  createRteWidgetDefinition,
  useRteContentWidth,
  useRteWidget,
} from "../../editor/runtime";
import { radius } from "../../../../themes/designTheme";

import { BlockLoadingOverlay } from '../../editor/core/BlockLoadingOverlay';
import { MediaBannerView } from '../structure/media/MediaBannerView';
import { mediaBannerAlignment } from '../structure/media/mediaBannerRendering';
import { MediaViewer } from './MediaViewer';
import { mediaResize } from './mediaResize';
import { decodeVideo, encodeVideo } from './mediaSerialization';
import { getMediaSelectionMenu } from './selectionMenu';
import { serializeMediaWidgetToHtml } from './toHtml';
import type { EditorVideoBlock, EditorVideoBlockData } from './types';
import { usePrepareMediaSave } from './usePrepareMediaSave';

interface VideoWidgetProps {
  block: EditorVideoBlock;
  contentWidth: number;
}

export function VideoWidget({ block, contentWidth }: VideoWidgetProps) {
  return (
    <VideoEditPreview
      node={encodeVideo(block.data)}
      contentWidth={contentWidth}
    />
  );
}

function VideoEditPreview({
  node,
  contentWidth,
}: {
  node: ReturnType<typeof encodeVideo>;
  contentWidth: number;
}) {
  const alignmentStyle = {
    alignSelf: mediaBannerAlignment(node),
  };

  return (
    <View style={[styles.wysiwygMediaBlock, alignmentStyle]}>
      <MediaBannerView contentWidth={contentWidth} node={node} isEditing />
    </View>
  );
}

const styles = StyleSheet.create({
  wysiwygMediaBlock: {
    position: 'relative',
    borderRadius: radius.md,
  },
});

function VideoWidgetEdit() {
  const { node } = useRteWidget();
  const preparing = usePrepareMediaSave<EditorVideoBlockData>(true);
  const width = useRteContentWidth();
  return (
    <>
      <VideoEditPreview node={node} contentWidth={width} />
      <BlockLoadingOverlay visible={preparing} />
    </>
  );
}
function VideoWidgetView() {
  const { node, isLast } = useRteWidget();
  const contentWidth = useRteContentWidth();
  return (
    <MediaViewer node={node} isLast={isLast} contentWidth={contentWidth} />
  );
}
function VideoWidgetComponent() {
  const { mode } = useRteWidget();
  return mode === 'edit' ? <VideoWidgetEdit /> : <VideoWidgetView />;
}
export const videoWidgetDefinition =
  createRteWidgetDefinition<EditorVideoBlockData>({
    key: 'video',
    wireType: 'media-video',
    wireTypes: ['media-video', 'video', 'media'],
    matches: raw =>
      raw.type === 'video' ||
      raw.type === 'media-video' ||
      (raw.type === 'media' && raw.mediaType === 'VIDEO'),
    decode: decodeVideo,
    encode: encodeVideo,
    component: VideoWidgetComponent,
    selectionMenu: context => getMediaSelectionMenu(context, 'video'),
    resize: mediaResize,
    toHtml: serializeMediaWidgetToHtml,
  });
