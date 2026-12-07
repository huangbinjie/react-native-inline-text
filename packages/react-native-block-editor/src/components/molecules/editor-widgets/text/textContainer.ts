/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Editable paragraph segments with lossless outer-node reconstruction.
 */
import type { WidgetRegistry } from '../../editor/core/registry/WidgetRegistry';
import { isNativeInlineNode } from '../../editor/core/text/inlineTextNodes';
import type { RichTextNode } from '../../editor/types';

export function singleParagraphChild(node: RichTextNode) {
  return node.children?.length === 1 ? node.children[0] : undefined;
}

export function splitTextContainer(
  node: RichTextNode,
  registry: WidgetRegistry,
): RichTextNode[] {
  const segments: RichTextNode[] = [];
  let inline: RichTextNode[] = [];
  const flush = () => {
    if (inline.length) {
      segments.push({ ...node, children: inline });
    }
    inline = [];
  };
  for (const child of node.children ?? []) {
    if (isNativeInlineNode(child, registry)) {
      inline.push(child);
    } else {
      flush();
      segments.push(child);
    }
  }
  flush();
  return segments;
}

export function joinTextContainer(
  nodes: RichTextNode[],
  source: RichTextNode,
): RichTextNode {
  const children: RichTextNode[] = [];
  let previousText = false;
  for (const node of nodes) {
    const text =
      node.type === source.type ||
      node.type === 'katana-paragraph' ||
      node.type === 'paragraph';
    if (text) {
      if (previousText) {
        children.push({ type: 'linebreak', version: 1 });
      }
      children.push(...(node.children ?? []));
    } else {
      children.push(node);
    }
    previousText = text;
  }
  return { ...source, children };
}
