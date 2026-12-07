/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Shared inline classification for paragraph and list rendering.
 */
import type { RichTextNode, RichTextRenderContext } from '../types';

export function isInlineRichTextNode(
  node: RichTextNode,
  context: RichTextRenderContext,
) {
  const definition = context.widgetRegistry.getViewByWireType(
    (node.type ?? '').toLowerCase(),
    node,
  );

  return definition?.kind === 'inline' || definition?.kind === 'hidden';
}
