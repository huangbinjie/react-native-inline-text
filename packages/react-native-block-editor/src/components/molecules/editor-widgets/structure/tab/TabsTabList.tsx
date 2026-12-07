/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Horizontally scrollable native tab titles with local visibility selection.
 */
import React, { useRef } from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';

import { AppPressable } from "../../../../atoms/ui/AppPressable";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import { colors } from "../../../../../themes/appTheme";

import { renderTabTitleChildren } from './TabTitle';
import { getTabText } from './tabEditing';
import { TAB_NODE, withoutTabPlaceholders } from './tabRendering';

interface TabsTabListProps {
  node: RichTextNode;
  activeIndex: number;
  onSelect: (index: number) => void;
  color: string;
  context: RichTextRenderContext;
  renderBlockNodes: RenderBlockNodes;
  titlePlaceholder?: string;
  renderTitle?: (title: RichTextNode, index: number) => React.ReactNode;
  renderTitleAccessory?: (
    title: RichTextNode,
    index: number,
  ) => React.ReactNode;
}

export function TabsTabList({
  node,
  activeIndex,
  onSelect,
  color,
  context,
  renderBlockNodes,
  titlePlaceholder,
  renderTitle,
  renderTitleAccessory,
}: TabsTabListProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef({ width: 0, offset: 0 });
  const layouts = useRef(new Map<number, { x: number; width: number }>());
  function revealTitle(index: number) {
    // Web: apps/web-common/components-ui/lexical/nodes/tabs/TabsClientInteraction.tsx:47-68.
    const layout = layouts.current.get(index);
    if (!layout || !viewport.current.width) return;
    const { width, offset } = viewport.current;
    let x = offset;
    if (layout.x < offset) x = layout.x;
    else if (layout.x + layout.width > offset + width)
      x = layout.x + layout.width - width;
    if (x !== offset)
      scroll.current?.scrollTo({ x: Math.max(0, x), animated: true });
  }
  return (
    <ScrollView
      ref={scroll}
      horizontal
      keyboardShouldPersistTaps="always"
      accessibilityRole="tablist"
      testID="rte-tabs-list"
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.list}
      onLayout={event => {
        viewport.current.width = event.nativeEvent.layout.width;
      }}
      onScroll={event => {
        viewport.current.offset = event.nativeEvent.contentOffset.x;
      }}
      scrollEventThrottle={16}
    >
      {(node.children ?? []).map((title, index) => {
        if (title.type !== TAB_NODE.TITLE)
          return renderBlockNodes(
            withoutTabPlaceholders([title]),
            `tab-list-${index}`,
            context,
          );
        const selected = index === activeIndex;
        const titleContext = {
          ...context,
          defaultTextStyle: {
            ...context.defaultTextStyle,
            color,
            fontWeight: selected ? ('600' as const) : ('400' as const),
          },
        };
        const titleChildren =
          titlePlaceholder && !getTabText(title).trim()
            ? [
                {
                  ...(title.children?.[0] ?? {
                    type: 'extended-heading',
                    tag: 'h2',
                  }),
                  children: [{ type: 'extended-text', text: titlePlaceholder }],
                },
              ]
            : withoutTabPlaceholders(title.children);
        const accessory = renderTitleAccessory?.(title, index);
        const titleButton = (
          <AppPressable
            key={index}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`rte-tab-title-${index}`}
            onLayout={
              accessory
                ? undefined
                : event => {
                    layouts.current.set(index, event.nativeEvent.layout);
                  }
            }
            onPress={() => {
              onSelect(index);
              revealTitle(index);
            }}
            style={[
              styles.title,
              { borderBottomColor: selected ? color : colors.transparent },
            ]}
          >
            {renderTitle
              ? renderTitle(title, index)
              : renderTabTitleChildren(
                  titleChildren,
                  titleContext,
                  renderBlockNodes,
                )}
          </AppPressable>
        );
        if (!accessory) return titleButton;
        return (
          <View
            key={index}
            testID={`rte-tab-item-${index}`}
            style={styles.tabItem}
            onLayout={event => {
              layouts.current.set(index, event.nativeEvent.layout);
              if (selected) revealTitle(index);
            }}
          >
            {titleButton}
            <View style={styles.titleAccessory}>{accessory}</View>
          </View>
        );
      })}
    </ScrollView>
  );
}

// Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:406-447.
const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  list: { gap: 16, paddingBottom: 8 },
  tabItem: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  titleAccessory: { alignSelf: 'center' },
  title: {
    // Web useRichTextTheme.ts:432-433 uses a flex row. An empty paragraph
    // before a heading must not become an extra row above that title.
    flexDirection: 'row',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderBottomWidth: 3,
  },
});
