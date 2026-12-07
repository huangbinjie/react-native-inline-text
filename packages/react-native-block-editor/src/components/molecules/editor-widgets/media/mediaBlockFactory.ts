/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default image/video block construction for external media adapters.
 */
import { createEditorBlockId } from '../../editor/core/text/text-runs';
import type { RichTextNode } from '../../editor/types';
import type {
  EditorImageBlock,
  EditorImageBlockData,
  EditorVideoBlock,
  MediaPosition,
} from './types';

const DEFAULT_EDITOR_IMAGE_URL =
  'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=1400&q=80';
const DEFAULT_EDITOR_VIDEO_URL = 'https://www.youtube.com/watch?v=ysz5S6PUM-U';

interface MediaBlockOptions {
  baseHeight?: number;
  baseWidth?: number;
  dirty?: boolean;
  height?: number | string;
  mediaFit?: string | null;
  position?: MediaPosition;
  sourceNode?: RichTextNode;
  width?: number | string;
}

// Image and video block data are structurally identical; share construction
// so both adapters stay in sync when a field is added or renamed.
function createMediaBlockData(
  url: string,
  caption: string,
  options: MediaBlockOptions,
): EditorImageBlockData {
  return {
    baseHeight: options.baseHeight,
    baseWidth: options.baseWidth,
    caption,
    height: options.height ?? '100%',
    mediaFit: options.mediaFit,
    position: options.position,
    sourceNode: options.sourceNode,
    url,
    width: options.width ?? '100%',
  };
}

export function createImageBlock(
  url = DEFAULT_EDITOR_IMAGE_URL,
  caption = 'Hero image block',
  options: MediaBlockOptions = {},
): EditorImageBlock {
  return {
    id: createEditorBlockId('image'),
    widgetKey: 'image',
    dirty: options.dirty,
    data: createMediaBlockData(url, caption, options),
  };
}

export function createVideoBlock(
  url = DEFAULT_EDITOR_VIDEO_URL,
  caption = 'Inline video block',
  options: MediaBlockOptions = {},
): EditorVideoBlock {
  return {
    id: createEditorBlockId('video'),
    widgetKey: 'video',
    dirty: options.dirty,
    data: createMediaBlockData(url, caption, options),
  };
}
