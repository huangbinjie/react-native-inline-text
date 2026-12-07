/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Image and video node data owned by the media definitions.
 */
import type { RteNodePosition } from '../../editor/core/selection-menu/types';
import type { EditorBlock } from '../../editor/edit/types';
import type { RichTextNode } from '../../editor/types';

export { RTE_NODE_POSITION as MEDIA_POSITION } from '../../editor/core/selection-menu/types';
export type MediaPosition = RteNodePosition;

export const MEDIA_TYPE = { IMAGE: 'IMAGE', VIDEO: 'VIDEO' } as const;
export type MediaType = (typeof MEDIA_TYPE)[keyof typeof MEDIA_TYPE];

interface EditorWidgetDataBase {
  sourceNode?: RichTextNode;
}
export interface EditorImageBlockData extends EditorWidgetDataBase {
  baseHeight?: number;
  baseWidth?: number;
  caption: string;
  height?: number | string;
  mediaFit?: string | null;
  position?: MediaPosition;
  url: string;
  width?: number | string;
}

export type EditorImageBlock = EditorBlock<EditorImageBlockData> & {
  widgetKey: 'image';
};

export interface EditorVideoBlockData extends EditorWidgetDataBase {
  baseHeight?: number;
  baseWidth?: number;
  caption: string;
  height?: number | string;
  mediaFit?: string | null;
  position?: MediaPosition;
  url: string;
  width?: number | string;
}

export type EditorVideoBlock = EditorBlock<EditorVideoBlockData> & {
  widgetKey: 'video';
};
