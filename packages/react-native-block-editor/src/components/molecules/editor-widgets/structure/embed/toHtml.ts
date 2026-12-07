/**
 * @author binmax
 * @date 2026-09-07
 * @description HTML export owned by the built-in structure/embed widget.
 */
import { isString } from 'es-toolkit';

import type {
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from "../../../editor/core/registry/types";

/** Export read-only structure nodes while preserving recursive children. */
export function serializeEmbedWidgetToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const type = isString(node.type) ? node.type : '';
  const sourceNode = node.sourceNode;
  if (type === 'embed' && sourceNode && typeof sourceNode === 'object') {
    return context.serializeNode(sourceNode as WidgetRaw);
  }

  if (
    type === 'horizontalrule' ||
    type === 'horizontal-rule' ||
    type === 'divider' ||
    type === 'hr'
  ) {
    return '<hr />';
  }
  if (type === 'linebreak' || type === 'line-break' || type === 'br') {
    return '<br />';
  }
  if (type === 'quote' || type === 'extended-quote') {
    return `<blockquote${context.serializeStyle(node.style)}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</blockquote>`;
  }

  return `<div${context.serializeStyle(node.style)}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</div>`;
}
