/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Encode structure text inputs as shared Web/App children and read legacy HTML.
 */
import { parseEnrichedHtmlToTextBlock } from "../text/nativeTextCodec";
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../editor/core/text/constants";
import type { RichTextNode } from "../../editor/types";

import { serializeSingleTextBlock } from '../text/textBlockEncoding';

/**
 * HTML retains the native input's formatting for reopening; children carry the
 * same content for every viewer. Always derive children from pending HTML.
 * Web reference: apps/web-common/components-ui/lexical/nodes/layout/
 * LayoutItemNode.tsx:124 and nodes/collapsible/CollapsibleTitleNode.tsx:88
 * import element children without reading the App's legacy html field.
 * Nodes without HTML keep their complete, potentially unknown Web subtree.
 */
export function serializeStructureText(node: RichTextNode): RichTextNode {
  const { html } = node;
  if (html === undefined) return node;
  // Empty html was also used as the initial input placeholder by old Columns.
  // Explicit native clearing emits <html><p></p></html>, which replaces children.
  if (!html) return node;

  const parsed = parseEnrichedHtmlToTextBlock(html, DEFAULT_EDITOR_TEXT_STYLE);
  return {
    ...node,
    children: serializeSingleTextBlock({
      id: 'structure-text',
      widgetKey: 'text',
      data: {
        ...parsed,
        listType: null,
        sourceNode: { indent: parsed.indent },
        style: DEFAULT_EDITOR_TEXT_STYLE,
      },
    }),
  };
}

export function serializeColumnsNode(node: RichTextNode): RichTextNode {
  return {
    ...node,
    children: node.children?.map(child =>
      child.type === 'layout-item' ? serializeStructureText(child) : child,
    ),
  };
}

/**
 * Web reference: apps/web-common/components-ui/lexical/nodes/collapsible/
 * CollapsibleToggleDecoratorNode.tsx:54 exports this explicit decorator node;
 * the read-only Event viewer does not run the editor's toggle insertion transform.
 */
export function serializeCollapsibleNode(node: RichTextNode): RichTextNode {
  return {
    ...node,
    children: node.children?.map(child => {
      if (child.type === 'collapsible-content') {
        return serializeStructureText(child);
      }
      if (child.type !== 'collapsible-title') return child;

      const title = serializeStructureText(child);
      if (title.children?.some(item => item.type === 'collapsible-toggle')) {
        return title;
      }
      const toggle = child.children?.find(
        item => item.type === 'collapsible-toggle',
      ) ?? { type: 'collapsible-toggle', version: 1 };
      return { ...title, children: [toggle, ...(title.children ?? [])] };
    }),
  };
}
