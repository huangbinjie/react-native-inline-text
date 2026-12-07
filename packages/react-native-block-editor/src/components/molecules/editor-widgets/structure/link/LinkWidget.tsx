/**
 * @author tiancheng-1m
 * @date 2026-10-21
 * @description Ordinary links with their node-owned codec and views.
 */
import React from 'react';

import {
  EditorBlockContent,
  createRteWidgetDefinition,
  hasNativeInlineChildren,
  useRteEditContext,
  useRteWidget,
} from "../../../editor/runtime";
import type { RteBusinessWidgetData } from "../../../editor/runtime";

import { LinkContent } from './LinkViewer';
import { isPlainLinkNode, linkCodec, serializeLinkHtml } from './linkCodec';
import { matchesLinkedImage } from './linkedImageData';

function PlainLink() {
  const { mode } = useRteWidget();
  if (mode === 'view') return <LinkContent />;
  return <PlainLinkEdit />;
}
function PlainLinkEdit() {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  return (
    <EditorBlockContent
      id={`${edit.runtime.blockId}/content`}
      nodes={edit.data.sourceNode.children ?? []}
      onChange={(children, options) =>
        edit.updateData(
          current => ({ sourceNode: { ...current.sourceNode, children } }),
          options,
        )
      }
    />
  );
}

export const plainLinkWidgetDefinition = createRteWidgetDefinition({
  key: 'plain-link',
  wireType: 'link',
  wireTypes: ['link', 'autolink'],
  kind: (node, registry) =>
    node.children?.length && hasNativeInlineChildren(node, registry)
      ? 'inline'
      : 'block',
  matches: (node, registry) =>
    isPlainLinkNode(node) &&
    !(
      registry.getByKey('image')?.wireTypes?.includes('link') &&
      matchesLinkedImage(node, registry)
    ),
  toHtml: serializeLinkHtml,
  ...linkCodec,
  component: PlainLink,
});
