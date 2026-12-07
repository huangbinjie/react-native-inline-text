/**
 * ImageWidget — 编辑器中的图片 Widget。
 *
 * 图片直接渲染；选中、焦点交接与角标由外层 RteSelectionFrame 管理。
 *
 * ## 图片尺寸计算
 * `block.width` 支持百分比值（如 '50%'）和绝对像素值。
 * `structure/media/mediaBannerRendering` 统一处理为像素值，并约束到 `contentWidth`。
 * 纵横比由 `block.baseWidth/baseHeight` 决定，缺失时保留 100px 占位。
 *
 * ## 依赖关系
 * - `../structure/media/MediaBannerView` — View / Edit 共用展示
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  createRteWidgetDefinition,
  useRteContentWidth,
  useRteEditContext,
  useRteWidget,
} from "../../editor/runtime";
import { radius } from "../../../../themes/designTheme";

import { BlockLoadingOverlay } from '../../editor/core/BlockLoadingOverlay';
import { registerAdjacentBlockRule } from '../../editor/core/adjacentBlockLayout';
import type { RichTextNode } from '../../editor/types';
import { LinkContent } from '../structure/link/LinkViewer';
import {
  isPlainLinkNode,
  serializeLinkHtml,
} from '../structure/link/linkCodec';
import {
  type LinkedImageData,
  decodeLinkableImage,
  encodeLinkedImage,
  getLinkedImageData,
  matchesLinkedImage,
} from '../structure/link/linkedImageData';
import { MediaBannerView } from '../structure/media/MediaBannerView';
import {
  mediaBannerAlignment,
  mediaBannerSize,
} from '../structure/media/mediaBannerRendering';
import { HtmlImageRenderer } from './HtmlImageRenderer';
import { createMediaInsertOption } from './MediaInsertDrawer';
import { MediaViewer } from './MediaViewer';
import { getImageLinkMenu } from './imageLinkMenu';
import { mediaResize } from './mediaResize';
import {
  IMAGE_WIRE_TYPES,
  decodeImage,
  encodeImage,
  matchesImageNode,
  readMediaPosition,
} from './mediaSerialization';
import { getMediaSelectionMenu } from './selectionMenu';
import { serializeMediaWidgetToHtml } from './toHtml';
import {
  type EditorImageBlock,
  type EditorImageBlockData,
  MEDIA_POSITION,
} from './types';
import { usePrepareMediaSave } from './usePrepareMediaSave';

interface ImageWidgetProps {
  block: EditorImageBlock;
  contentWidth: number;
}

export function ImageWidget({ block, contentWidth }: ImageWidgetProps) {
  const node = encodeImage(block.data);
  const alignmentStyle = {
    alignSelf: mediaBannerAlignment(node),
  };

  return (
    <View style={[styles.wysiwygMediaBlock, alignmentStyle]}>
      <MediaBannerView node={node} contentWidth={contentWidth} isEditing />
    </View>
  );
}

const styles = StyleSheet.create({
  wysiwygMediaBlock: {
    position: 'relative',
    borderRadius: radius.md,
  },
});

function ImageWidgetEdit() {
  const edit = useRteEditContext<LinkedImageData>();
  const preparing = usePrepareMediaSave<LinkedImageData>(false);
  const width = useRteContentWidth();
  return (
    <>
      <ImageWidget
        block={{
          id: edit.runtime.blockId,
          widgetKey: 'image',
          data: getLinkedImageData(edit.data),
        }}
        contentWidth={width}
      />
      <BlockLoadingOverlay visible={preparing} />
    </>
  );
}
function ImageWidgetView() {
  const { node, isLast } = useRteWidget();
  const contentWidth = useRteContentWidth();
  return (
    <MediaViewer node={node} isLast={isLast} contentWidth={contentWidth} />
  );
}
function ImageWidgetComponent() {
  const { mode, node } = useRteWidget();
  if (mode === 'edit') return <ImageWidgetEdit />;
  return node.type === 'link' ? <LinkContent /> : <ImageWidgetView />;
}

export const imageWidgetDefinition = createRteWidgetDefinition<LinkedImageData>(
  {
    key: 'image',
    wireType: 'media',
    wireTypes: [...IMAGE_WIRE_TYPES, 'link'],
    matches: (node, registry) =>
      node.type === 'link'
        ? matchesLinkedImage(node, registry)
        : matchesImageNode(node),
    decode: decodeLinkableImage,
    encode: encodeLinkedImage,
    component: ImageWidgetComponent,
    resolveLinkTarget: payload =>
      payload.node && !isPlainLinkNode(payload.node) ? null : payload,
    selectionMenu: context =>
      getMediaSelectionMenu(context, 'image', getImageLinkMenu(context)),
    resize: {
      ...mediaResize,
      getLayout: (node, width) =>
        mediaResize.getLayout(getImageNodeFromBlock(node), width),
    },
    insert: createMediaInsertOption(),
    toHtml(node, context) {
      if (node.type !== 'link')
        return serializeMediaWidgetToHtml(node, context);
      return isPlainLinkNode(node)
        ? serializeLinkHtml(node, context)
        : context.serializeChildren(node.children);
    },
    htmlRenderers: { img: HtmlImageRenderer },
  },
);

export function getImageNodeFromBlock(node: RichTextNode): RichTextNode {
  return node.type === 'link' ? node.children![0] : node;
}

type ImagePosition = NonNullable<EditorImageBlockData['position']>;

function isRightPosition(position: ImagePosition): boolean {
  return (
    position === MEDIA_POSITION.RIGHT || position === MEDIA_POSITION.FLOAT_RIGHT
  );
}

function setImageBlockPosition(
  block: RichTextNode,
  position: ImagePosition,
): RichTextNode {
  const image = encodeImage({
    ...decodeImage(getImageNodeFromBlock(block)),
    position,
  });
  return block.type === 'link' ? { ...block, children: [image] } : image;
}

export const imageAdjacentBlockRule = {
  // Web origin/release: lexical/theme/useRichTextTheme.ts:1131–1150 anchors floats
  // to their edges; :1196–1215 aligns blocks with auto margins. App keeps pairs
  // on one row whenever their widths fit, while honoring those edge anchors.
  layout: (
    firstBlock: RichTextNode,
    secondBlock: RichTextNode,
    contentWidth: number,
  ) => {
    const first = getImageNodeFromBlock(firstBlock);
    const second = getImageNodeFromBlock(secondBlock);
    const firstPosition = readMediaPosition(first) ?? MEDIA_POSITION.LEFT;
    const secondPosition = readMediaPosition(second) ?? MEDIA_POSITION.LEFT;
    const { width: firstWidth } = mediaBannerSize(first, contentWidth);
    const { width: secondWidth } = mediaBannerSize(second, contentWidth);
    const remainingWidth = contentWidth - firstWidth - secondWidth;
    if (remainingWidth < 0) return;
    const firstRight = isRightPosition(firstPosition);
    const secondRight = isRightPosition(secondPosition);
    const firstCentered = firstPosition === MEDIA_POSITION.CENTER;
    const secondCentered = secondPosition === MEDIA_POSITION.CENTER;
    let firstX: number;
    let secondX: number;
    if (firstCentered && secondCentered) {
      firstX = remainingWidth / 2;
      secondX = firstX + firstWidth;
    } else if (firstCentered) {
      firstX = (secondRight ? 0 : secondWidth) + remainingWidth / 2;
      secondX = secondRight ? contentWidth - secondWidth : 0;
    } else if (secondCentered) {
      firstX = firstRight ? contentWidth - firstWidth : 0;
      secondX = (firstRight ? 0 : firstWidth) + remainingWidth / 2;
    } else if (firstRight) {
      firstX = contentWidth - firstWidth;
      secondX = secondRight ? remainingWidth : 0;
    } else {
      firstX = 0;
      secondX = secondRight ? contentWidth - secondWidth : firstWidth;
    }
    return [
      { width: firstWidth, x: firstX },
      { width: secondWidth, x: secondX },
    ] as const;
  },
  swap: (first: RichTextNode, second: RichTextNode) => {
    const firstPosition =
      readMediaPosition(getImageNodeFromBlock(first)) ?? MEDIA_POSITION.LEFT;
    const secondPosition =
      readMediaPosition(getImageNodeFromBlock(second)) ?? MEDIA_POSITION.LEFT;
    if (isRightPosition(firstPosition) === isRightPosition(secondPosition))
      return;
    return [
      setImageBlockPosition(first, secondPosition),
      setImageBlockPosition(second, firstPosition),
    ] as const;
  },
};
registerAdjacentBlockRule(imageWidgetDefinition, imageAdjacentBlockRule);
