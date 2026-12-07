/**
 * @author Bin Huang
 * @date 2026-09-28
 * @description Edit-mode read-only projection of a protected group.
 */
import React from 'react';
import { View } from 'react-native';

import { useRteWidgetRegistry } from "../../../editor/core/context/RteHostContext";
import {
  createRteWidgetDefinition,
  useRteContentWidth,
  useRteEditContext,
  useRteRenderChildren,
  useRteWidget,
} from "../../../editor/runtime";
import type { RichTextNode } from "../../../editor/types";
import { parseCssTextStyle } from "../../../editor/utils/textStyles";
import { renderRichTextBlockNode } from "../../../editor/view/renderers/renderBlockNodes";
import { colors } from "../../../../../themes/appTheme";

import { usePrepareSourceMediaSave } from '../../media/usePrepareSourceMediaSave';
import type { EditorEmbedBlockData } from '../embed/types';
import { GroupViewer } from './GroupViewer';

export function GroupWidget({
  contentWidth,
  node,
}: {
  contentWidth: number;
  node: RichTextNode;
}) {
  const widgetRegistry = useRteWidgetRegistry();
  const backgroundColor =
    parseCssTextStyle(node.style).backgroundColor ?? colors.shades.a5;
  const children = node.children ?? [];
  const context = {
    contentWidth,
    disableLinkNavigation: true,
    onLinkPress: () => undefined,
    onMediaPress: () => undefined,
    widgetRegistry,
  };

  return (
    <View pointerEvents="none" style={{ backgroundColor }}>
      {children.map((child, index) =>
        renderRichTextBlockNode(
          child,
          `protected-group-child-${index}`,
          context,
          index === children.length - 1,
        ),
      )}
    </View>
  );
}

function GroupEdit() {
  usePrepareSourceMediaSave();
  const edit = useRteEditContext<EditorEmbedBlockData>();
  const width = useRteContentWidth();
  return <GroupWidget node={edit.data.sourceNode} contentWidth={width} />;
}
function GroupView() {
  const { node } = useRteWidget();
  const { renderBlockChildren } = useRteRenderChildren();
  return <GroupViewer node={node} renderChildren={renderBlockChildren} />;
}
function GroupComponent() {
  const { mode } = useRteWidget();
  return mode === 'edit' ? <GroupEdit /> : <GroupView />;
}
export const groupWidgetDefinition =
  createRteWidgetDefinition<EditorEmbedBlockData>({
    key: 'group',
    wireType: 'protected-content',
    decode: sourceNode => ({ embedKind: 'group', sourceNode }),
    encode: data => data.sourceNode,
    component: GroupComponent,
    toHtml: (node, context) =>
      `<div data-waitlist-email-protected-content="true">${context.serializeChildren(node.children)}</div>`,
  });
