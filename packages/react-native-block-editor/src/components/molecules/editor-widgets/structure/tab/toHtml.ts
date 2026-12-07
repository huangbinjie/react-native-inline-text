/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description HTML export for the Event RTE tabs structure.
 */
import type {
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from "../../../editor/core/registry/types";

import { TAB_NODE } from './tabRendering';

const FIRST_TAB_INDEX = 0;

function serializeTabTitle(
  node: WidgetRaw,
  index: number,
  context: WidgetHtmlSerializeContext,
): string {
  const active = index === FIRST_TAB_INDEX;
  return `<div role="tab"${context.serializeAttribute('aria-selected', active)}${context.serializeAttribute('tabindex', active ? 0 : -1)}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</div>`;
}

function serializeTabPanel(
  node: WidgetRaw,
  index: number,
  context: WidgetHtmlSerializeContext,
): string {
  const active = index === FIRST_TAB_INDEX;
  return `<div role="tabpanel"${active ? '' : ' hidden'}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</div>`;
}

function serializeTabsChildren(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const children = (node.children as WidgetRaw[] | undefined) ?? [];
  if (node.type === TAB_NODE.CONTAINER) {
    return children.map(child => serializeTabsNode(child, context)).join('');
  }
  if (node.type === TAB_NODE.LIST) {
    return children
      .map((child, index) =>
        child.type === TAB_NODE.TITLE
          ? serializeTabTitle(child, index, context)
          : serializeTabsNode(child, context),
      )
      .join('');
  }
  if (node.type === TAB_NODE.CONTENT) {
    return children
      .map((child, index) =>
        child.type === TAB_NODE.PANEL
          ? serializeTabPanel(child, index, context)
          : serializeTabsNode(child, context),
      )
      .join('');
  }
  return context.serializeChildren(children);
}

function serializeTabsNode(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const type = node.type;
  if (
    type === TAB_NODE.TITLE_PLACEHOLDER ||
    type === TAB_NODE.CONTENT_PLACEHOLDER
  ) {
    return '';
  }
  if (type === TAB_NODE.CONTAINER) {
    return `<div${context.serializeAttribute('data-active-tab-index', FIRST_TAB_INDEX)}${context.serializeStyle(node.style)}>${serializeTabsChildren(node, context)}</div>`;
  }
  if (type === TAB_NODE.LIST || type === TAB_NODE.CONTENT) {
    return `<div${type === TAB_NODE.LIST ? ' role="tablist"' : ''}>${serializeTabsChildren(node, context)}</div>`;
  }
  if (type === TAB_NODE.TITLE)
    return serializeTabTitle(node, FIRST_TAB_INDEX, context);
  if (type === TAB_NODE.PANEL)
    return serializeTabPanel(node, FIRST_TAB_INDEX, context);
  return context.serializeChildren(node.children as WidgetRaw[] | undefined);
}

export function serializeTabsWidgetToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  return serializeTabsNode(node, context);
}
