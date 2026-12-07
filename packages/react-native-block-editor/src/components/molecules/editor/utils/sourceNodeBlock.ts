/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Identify opaque source-node data without coupling editor commands to widget keys.
 */
import type { EditorBlock } from '../edit/types';
import type { RichTextNode } from '../types';
import { isRecord } from './common';

export type EditorSourceNodeBlock = EditorBlock<{ sourceNode: RichTextNode }>;

export function isSourceNodeBlock(
  block?: EditorBlock<unknown> | null,
): block is EditorSourceNodeBlock {
  return !!block && isRecord(block.data) && isRecord(block.data.sourceNode);
}
