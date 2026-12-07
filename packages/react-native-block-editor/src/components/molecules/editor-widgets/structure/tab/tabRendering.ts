/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Tabs wire types, read-only placeholder filtering and native positioning.
 */
import type { ViewStyle } from 'react-native';

import type { RichTextNode } from "../../../editor/types";
import { parseLength } from "../../../editor/utils/common";

import {
  resolveRteNodePosition,
  rteNodeAlignSelf,
} from '../../shared/rteNodePosition';

export const TAB_NODE = {
  CONTAINER: 'tabs-container',
  LIST: 'tabs-tab-list',
  TITLE: 'tabs-title',
  CONTENT: 'tabs-content',
  PANEL: 'tabs-content-panel',
  TITLE_PLACEHOLDER: 'tabs-title-placeholder',
  CONTENT_PLACEHOLDER: 'tabs-content-placeholder',
} as const;

// Web origin/release: apps/web-common/components-ui/lexical/server/
// BaseLexicalNodeRenderer.tsx:180-182. Placeholder labels never enter read-only output.
export function withoutTabPlaceholders(
  nodes: RichTextNode[] = [],
): RichTextNode[] {
  return nodes
    .filter(
      node =>
        node.type !== TAB_NODE.TITLE_PLACEHOLDER &&
        node.type !== TAB_NODE.CONTENT_PLACEHOLDER,
    )
    .map(node =>
      node.children && node.type !== TAB_NODE.CONTAINER
        ? { ...node, children: withoutTabPlaceholders(node.children) }
        : node,
    );
}

// Web: nodes/tabs/TabsContainerServerView.tsx:21-27 and
// nodes/utilities/getPositionedNodeClassName.ts:16-37 (under the shared lexical directory).
export function getTabContainerStyle(node: RichTextNode): ViewStyle {
  const width = typeof node.width === 'string' ? node.width.trim() : '';
  const nativeWidth = width.endsWith('%')
    ? (width as `${number}%`)
    : parseLength(width);
  const position = resolveRteNodePosition(node);
  const alignSelf = rteNodeAlignSelf(node);
  // Native preserves float alignment; adjacent text cannot wrap around a View.
  return {
    width: nativeWidth ?? '100%',
    alignSelf,
    maxWidth:
      position === 'float-left' || position === 'float-right'
        ? '100%'
        : undefined,
  };
}
