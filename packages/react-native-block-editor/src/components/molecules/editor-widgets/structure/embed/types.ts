/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Opaque embed data owned by the external embed node.
 */
import type { EditorBlock } from '../../../editor/edit/types';
import type { RichTextNode } from '../../../editor/types';

/**
 * Read-only embed block for richtext nodes that the editor does not
 * structurally understand (event banners, ticket banners, lineup, etc.).
 * Always renders the original `sourceNode` via the rich-text renderer and is
 * round-tripped back as that exact node when serialising.
 */
export interface EditorEmbedBlockData {
  embedKind: string;
  sourceNode: RichTextNode;
}

export type EditorEmbedBlock = EditorBlock<EditorEmbedBlockData> & {
  widgetKey: 'embed';
};
