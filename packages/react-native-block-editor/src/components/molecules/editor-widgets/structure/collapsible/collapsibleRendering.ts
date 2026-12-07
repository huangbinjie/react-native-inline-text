/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Collapsible view projection, legacy HTML support and native positioning.
 */
import type { ViewStyle } from 'react-native';

import type { WidgetRegistry } from "../../../editor/core/registry/WidgetRegistry";
import type { RichTextNode } from "../../../editor/types";
import { parseLength } from "../../../editor/utils/common";

import { rteNodeAlignSelf } from '../../shared/rteNodePosition';
import { serializeStructureText } from '../structureTextSerialization';

export const COLLAPSIBLE_NODE = {
  CONTAINER: 'collapsible-container',
  TITLE: 'collapsible-title',
  CONTENT: 'collapsible-content',
  TOGGLE: 'collapsible-toggle',
  PLACEHOLDER: 'collapsible-title-placeholder',
} as const;

// Web origin/release: apps/web-common/components-ui/lexical/nodes/collapsible/
// CollapsibleContainerServerView.tsx:38-46 and server/BaseLexicalNodeRenderer.tsx:152-153.
// Keep view projection separate from saving, which may repair missing toggles.
export function resolveCollapsibleViewChildren(
  nodes: RichTextNode[] = [],
  registry: WidgetRegistry,
): RichTextNode[] {
  return nodes
    .filter(node => node.type !== COLLAPSIBLE_NODE.PLACEHOLDER)
    .flatMap<RichTextNode>(node => {
      if (node.type === COLLAPSIBLE_NODE.CONTAINER) return node;
      // Other widgets own their structural protocols (Tabs/Table/business descendants).
      const widget = registry.getByWireType(node.type ?? '', node);
      if (widget && widget.key !== 'text') return node;
      const isTitle = node.type === COLLAPSIBLE_NODE.TITLE;
      const projected =
        isTitle || node.type === COLLAPSIBLE_NODE.CONTENT
          ? serializeStructureText(node)
          : node;
      // Legacy HTML stores title text only; preserve decorators that actually existed.
      const toggles =
        isTitle && projected !== node
          ? (node.children ?? []).filter(
              child => child.type === COLLAPSIBLE_NODE.TOGGLE,
            )
          : [];
      const children = resolveCollapsibleViewChildren(
        projected.children,
        registry,
      );
      // BaseLexicalNodeRenderer.tsx:192-193 recurses through unknown wrappers.
      if (
        !isTitle &&
        node.type !== COLLAPSIBLE_NODE.CONTENT &&
        node.type !== COLLAPSIBLE_NODE.TOGGLE &&
        !registry.getViewByWireType(node.type ?? '', node)
      )
        return children;
      return projected.children
        ? { ...projected, children: [...toggles, ...children] }
        : projected;
    });
}

// Web: CollapsibleContainerServerView.tsx:31-36 and
// nodes/utilities/getPositionedNodeClassName.ts:16-37 (under the shared lexical directory).
// Web #17868: lexical/nodes/collapsible/utils/mapLegacyDividerColor.ts.
export function resolveCollapsibleDividerColor(node: RichTextNode) {
  const color = node.dividerColor;
  if ((node.version || 1) === 1 && color === '#CFCFCF') return undefined;
  return typeof color === 'string' ? color : undefined;
}

export function normalizeCollapsibleNode(node: RichTextNode): RichTextNode {
  return {
    ...node,
    dividerColor: resolveCollapsibleDividerColor(node),
    version: Math.max(2, node.version || 1),
  };
}

export function getCollapsibleContainerStyle(node: RichTextNode): ViewStyle {
  const width = typeof node.width === 'string' ? node.width.trim() : '';
  const nativeWidth = /^\d+(?:\.\d+)?%$/.test(width)
    ? (width as `${number}%`)
    : parseLength(width);
  const alignSelf = rteNodeAlignSelf(node);
  // Native keeps legacy float alignment; adjacent text cannot wrap around a View.
  return { width: nativeWidth ?? '100%', alignSelf };
}
