/**
 * @author binmax
 * @date 2026-09-07
 * @description HTML export owned by the built-in table widget.
 */
import { isString } from 'es-toolkit';

import type {
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from "../../../editor/core/registry/types";

export function serializeTableWidgetToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const type = isString(node.type) ? node.type : '';
  if (type === 'katana-table-row' || type === 'table-row') {
    return serializeTableRowToHtml(node, context);
  }
  if (type === 'katana-table-cell' || type === 'table-cell') {
    return serializeTableCellToHtml(node, context);
  }

  const rows = context.serializeChildren(
    node.children as WidgetRaw[] | undefined,
  );
  return `<table${context.serializeStyle(node.style)}><tbody>${rows}</tbody></table>`;
}

export function serializeTableRowToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  return `<tr${context.serializeStyle(node.style)}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</tr>`;
}

export function serializeTableCellToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const tag = Number(node.headerState) > 0 ? 'th' : 'td';
  const spans = `${context.serializeAttribute('colspan', Number(node.colSpan) > 1 ? node.colSpan : undefined)}${context.serializeAttribute('rowspan', Number(node.rowSpan) > 1 ? node.rowSpan : undefined)}`;
  const children = context.serializeChildren(
    node.children as WidgetRaw[] | undefined,
  );
  return `<${tag}${spans}${context.serializeStyle(node.style)}>${children}</${tag}>`;
}
