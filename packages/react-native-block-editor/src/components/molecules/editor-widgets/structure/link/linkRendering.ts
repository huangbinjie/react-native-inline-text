/**
 * @author 黄斌杰
 * @date 2026-12-04
 * @description Resolve native links through the current editor registry.
 */
import type {
  RichTextLinkPayload,
  RichTextLinkTarget,
  RichTextRenderContext,
} from '../../../editor/types';

export function resolveLinkTarget(
  payload: RichTextLinkPayload,
  context: Pick<
    RichTextRenderContext,
    'disableLinkNavigation' | 'widgetRegistry'
  >,
): RichTextLinkTarget | null {
  if (context.disableLinkNavigation) return null;
  const { node } = payload;
  const resolver = node?.type
    ? context.widgetRegistry.getByWireType(node.type, node)?.resolveLinkTarget
    : undefined;
  return resolver ? resolver(payload) : payload;
}
