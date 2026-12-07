/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Inline and block link projections using the existing recursive renderer.
 */
import React from 'react';
import { Text, type TextStyle, View } from 'react-native';

import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { EDITOR_LINK_STYLE } from "../../../editor/constants";
import type {
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import { resolveRenderFontFamily } from "../../../editor/utils/fontFamily";

import { useRteWidget } from '../../../editor/core/context/RteWidgetContext';
import type { WidgetViewProps } from '../../../editor/core/registry/types';
import { hasNativeInlineChildren } from '../../../editor/core/text/inlineTextNodes';
import { readLinkUrl } from './linkCodec';
import { resolveLinkTarget } from './linkRendering';

function unwrapLinkChildren(
  nodes: RichTextNode[] = [],
  context: RichTextRenderContext,
): RichTextNode[] {
  return nodes.flatMap(child =>
    context.widgetRegistry.getViewByWireType(child.type ?? '', child)
      ? [child]
      : unwrapLinkChildren(child.children, context),
  );
}

// Web origin/release: apps/web-common/components-ui/lexical/components/link/
// Link.tsx:18-39 and nodes/link/AutoLinkServerView.tsx:17-25.
// This is an anchor around children, with no fetched preview or banner card.
export function LinkViewer({
  context,
  node,
  nodeKey,
  renderBlockNodes,
  renderInlineNodes,
}: WidgetViewProps) {
  const { mode } = useRteWidget();
  const unlinked = node.type === 'autolink' && Boolean(node.isUnlinked);
  const inline = hasNativeInlineChildren(node, context.widgetRegistry);
  const children = unwrapLinkChildren(node.children, context);
  if (unlinked) {
    return inline ? (
      <Text>{renderInlineNodes?.(children, nodeKey, context)}</Text>
    ) : (
      <View>{renderBlockNodes?.(children, nodeKey, context)}</View>
    );
  }

  const url = readLinkUrl(node, '#');
  const target =
    mode === 'edit' ? null : resolveLinkTarget({ node, url }, context);
  const disabled = target === null;
  const style: TextStyle = {
    color: EDITOR_LINK_STYLE.color,
    fontFamily: resolveRenderFontFamily(
      context,
      context.inheritedFontFamily ?? context.defaultFontFamily,
      {
        fontWeight: context.inheritedFontWeight,
        fontStyle: context.inheritedFontStyle,
      },
    ),
  };
  const childContext = {
    ...context,
    inheritedTextColor: style.color,
    inheritedTextStyle: { ...context.inheritedTextStyle, ...style },
    defaultTextStyle: { ...context.defaultTextStyle, ...style },
  };
  // Web RichTextLink.tsx:30-51 keeps content but removes navigation in Edit.
  // Read-only projections inside an editor opt out via disableLinkNavigation.
  const linkProps = {
    accessibilityRole: 'link' as const,
    accessibilityHint: node.title ?? undefined,
    accessibilityState: { disabled },
    onPress: target ? () => context.onLinkPress(target) : undefined,
  };

  if (inline) {
    return (
      <Text {...linkProps} style={style}>
        {renderInlineNodes?.(children, nodeKey, childContext)}
      </Text>
    );
  }

  // RN block/media children cannot live in Text. A non-collapsable pressable
  // keeps an empty anchor shell and lets image taps reach the link; media
  // already uses the non-fullscreen projection in the shared media renderer.
  return (
    <AppPressable
      {...linkProps}
      accessible
      collapsable={false}
      disabled={disabled}
      pressedOpacity={1}
    >
      {renderBlockNodes?.(children, nodeKey, childContext)}
    </AppPressable>
  );
}

/** Shared native Link projection for a custom Widget's view branch. */
export function LinkContent() {
  const {
    view,
    node,
    nodeKey,
    isLast,
    renderBlockChildren,
    renderInlineChildren,
  } = useRteWidget();
  return view ? (
    <LinkViewer
      node={node}
      nodeKey={nodeKey}
      isLast={isLast}
      context={view}
      renderBlockNodes={renderBlockChildren}
      renderInlineNodes={renderInlineChildren}
    />
  ) : null;
}
