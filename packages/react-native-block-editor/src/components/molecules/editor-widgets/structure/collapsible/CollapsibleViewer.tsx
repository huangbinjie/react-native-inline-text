/**
 * CollapsibleViewer — 折叠内容只读渲染器。
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Render Web collapsible children in document order with retained content.
 */
import { useBoolean } from 'ahooks';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppPressable } from "../../../../atoms/ui/AppPressable";
import {
  RteHostProvider,
  useRteHost,
} from "../../../editor/core/context/RteHostContext";
import { useRteWidget } from "../../../editor/runtime";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import { colors } from "../../../../../themes/appTheme";

import { useDefaultWidgetStyles } from '../../shared/defaultWidgetStyles';
import { CollapsibleToggleIcon } from './CollapsibleToggleIcon';
import {
  COLLAPSIBLE_NODE,
  getCollapsibleContainerStyle,
  resolveCollapsibleDividerColor,
  resolveCollapsibleViewChildren,
} from './collapsibleRendering';
import { collapsibleStyles as styles } from './styles';

interface CollapsibleViewerProps {
  context: RichTextRenderContext;
  isLast: boolean;
  node: RichTextNode;
  renderBlockNodes: RenderBlockNodes;
}

export function CollapsibleViewer({
  context,
  isLast,
  node,
  renderBlockNodes,
}: CollapsibleViewerProps) {
  const { t } = useTranslation();
  const { currentBlock, presentationMode } = useRteWidget();
  const [open, { toggle, set: setOpen }] = useBoolean(node.open !== false);
  const [measuredWidth, setMeasuredWidth] = useState<number>();
  const host = useRteHost();
  const widgetStyles = useDefaultWidgetStyles();
  const children = useMemo(
    () => resolveCollapsibleViewChildren(node.children, context.widgetRegistry),
    [node.children, context.widgetRegistry],
  );
  useEffect(() => {
    setOpen(node.open !== false);
  }, [node.open, setOpen]);

  // Web origin/release: apps/web-common/components-ui/lexical/nodes/collapsible/
  // CollapsibleContainerServerView.tsx:20-46. Rendering never inserts a missing toggle.
  const dividerColor =
    resolveCollapsibleDividerColor(node) ??
    widgetStyles.dividerColor ??
    colors.shades[300];
  // Web origin/release: lexical/theme/useRichTextTheme.ts:290-307.
  // Consecutive collapsibles have no gap, and their touching borders share a row.
  const previous = currentBlock?.prev?.node;
  const followedByCollapsible =
    currentBlock?.next?.node.type === COLLAPSIBLE_NODE.CONTAINER;
  const sharesPreviousDivider =
    previous?.type === COLLAPSIBLE_NODE.CONTAINER &&
    previous.showDivider !== false &&
    node.showDivider !== false;
  const titleColor = widgetStyles.sectionTitleColor ?? colors.shades[900];
  const contentWidth = measuredWidth ?? context.contentWidth;
  const childContext = { ...context, contentWidth };
  const titleContext: RichTextRenderContext = {
    ...childContext,
    defaultTextStyle: {
      ...context.defaultTextStyle,
      color: titleColor,
      fontWeight: '700',
    },
    inheritedTextColor: titleColor,
  };
  const label = open ? t('event:CollapseSection') : t('event:ExpandSection');

  function renderChildren(nodes: RichTextNode[] | undefined, key: string) {
    return (nodes ?? []).map((child, index) => {
      const childKey = `${key}-${index}`;
      if (child.type === COLLAPSIBLE_NODE.TITLE) {
        return (
          <AppPressable
            key={childKey}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ expanded: open }}
            onPress={toggle}
            style={[styles.header, styles.viewHeader]}
          >
            {(child.children ?? []).map((titleChild, titleIndex) =>
              titleChild.type === COLLAPSIBLE_NODE.TOGGLE ? (
                <View
                  key={titleIndex}
                  style={styles.toggle}
                  testID="rte-collapsible-toggle"
                >
                  <CollapsibleToggleIcon
                    buttonType={node.buttonType}
                    open={open}
                    color={titleColor}
                  />
                </View>
              ) : (
                <View key={titleIndex} style={styles.viewTitleText}>
                  {renderBlockNodes(
                    [titleChild],
                    `${childKey}-title-${titleIndex}`,
                    titleContext,
                  )}
                </View>
              ),
            )}
          </AppPressable>
        );
      }
      // Web CollapsibleContentServerView.tsx:16-19 renders the body unconditionally.
      // Rich-text exception: hidden descendants retain state and run their own effects/queries.
      return (
        <View
          key={childKey}
          testID={
            child.type === COLLAPSIBLE_NODE.CONTENT
              ? 'rte-collapsible-content'
              : undefined
          }
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          style={[
            // Web's --open spacing class follows the supplied JSON, not user toggles
            // (CollapsibleContainerServerView.tsx:53, useRichTextTheme.ts:293-296).
            child.type === COLLAPSIBLE_NODE.CONTENT &&
              node.open !== false &&
              styles.content,
            !open && styles.hidden,
          ]}
        >
          {/* Web origin/release: lexical/theme/useRichTextTheme.ts:294-298
              draws the outline for open collapsible content in the editor. */}
          {child.type === COLLAPSIBLE_NODE.CONTENT &&
            node.open !== false &&
            open &&
            presentationMode === 'edit' && (
              <View pointerEvents="none" style={styles.editContentOutline} />
            )}
          {child.type === COLLAPSIBLE_NODE.CONTENT
            ? renderBlockNodes(child.children, childKey, childContext)
            : renderBlockNodes([child], childKey, childContext)}
        </View>
      );
    });
  }

  return (
    <View
      testID="rte-collapsible"
      style={[
        getCollapsibleContainerStyle(node),
        node.showDivider !== false && [
          styles.divider,
          dividerColor ? { borderColor: dividerColor } : null,
        ],
        sharesPreviousDivider && styles.overlapDivider,
        !isLast && !followedByCollapsible && styles.blockSpacing,
      ]}
      onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
    >
      <RteHostProvider value={{ ...host, contentWidth }}>
        {renderChildren(children, 'collapsible')}
      </RteHostProvider>
    </View>
  );
}
