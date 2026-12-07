/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Native text eligibility and opaque inline-node identity.
 */
import type { RichTextLinkPayload, RichTextNode } from '../../types';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import type { EditorTextLinkDraft, EditorTextRun } from './types';

/** Eligibility belongs to the registered node, independently of its viewer. */
export function isNativeInlineNode(
  node: RichTextNode,
  registry?: WidgetRegistry,
): boolean {
  if (!registry) return false;
  const definition = registry.getByWireType(node.type ?? '', node);
  return (
    (typeof definition?.kind === 'function'
      ? definition.kind(node, registry)
      : definition?.kind) === 'inline'
  );
}

export function hasNativeInlineChildren(
  node: RichTextNode,
  registry?: WidgetRegistry,
): boolean {
  return (node.children ?? []).every(child =>
    isNativeInlineNode(child, registry),
  );
}

/** Keep a text surface's inline nodes in one paragraph in both modes. */
export function wrapInlineTextNodes(
  nodes: RichTextNode[],
  registry: WidgetRegistry,
): RichTextNode[] {
  const wrap = registry.getByKey('text')?.textBlocks?.wrap;
  return wrap && nodes.every(node => isNativeInlineNode(node, registry))
    ? [wrap(nodes)]
    : nodes;
}

export function sameTextLink(
  a?: EditorTextLinkDraft | null,
  b?: EditorTextLinkDraft | null,
): boolean {
  if (!a || !b) return !a && !b;
  if (a.key || b.key) return a.key === b.key;
  return a.url === b.url;
}

export function linkPayloadFromNativePress(
  runs: readonly EditorTextRun[],
  key: string,
  url: string,
): RichTextLinkPayload | undefined {
  const link = runs.find(run =>
    key ? run.link?.key === key : run.link?.url === url,
  )?.link;
  return link ? { node: link.sourceNode, url: link.url } : undefined;
}

export function canRenderTextNodes(
  nodes: readonly RichTextNode[],
  registry?: WidgetRegistry,
): boolean {
  if (!registry) return false;
  return nodes.every(
    node =>
      isNativeInlineNode(node, registry) ||
      (registry
        .getByWireType(node.type ?? '', node)
        ?.textBlocks?.canRender(node, registry) ??
        false),
  );
}
