/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Read-only Tabs structure, retained panels and recursive child rendering.
 */
import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';

import {
  RteHostProvider,
  useRteHost,
} from "../../../editor/core/context/RteHostContext";
import { RteAnchorRevealProvider } from "../../../editor/runtime";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";

import { useDefaultWidgetStyles } from '../../shared/defaultWidgetStyles';
import { TabsTabList } from './TabsTabList';
import {
  TAB_NODE,
  getTabContainerStyle,
  withoutTabPlaceholders,
} from './tabRendering';

interface TabsViewerProps {
  node: RichTextNode;
  context: RichTextRenderContext;
  renderBlockNodes: RenderBlockNodes;
  activeIndex?: number;
  onSelect?: (index: number) => void;
  titlePlaceholder?: string;
  renderTitle?: (title: RichTextNode, index: number) => React.ReactNode;
  renderTitleAccessory?: (
    title: RichTextNode,
    index: number,
  ) => React.ReactNode;
  renderPanel?: (panel: RichTextNode, index: number) => React.ReactNode;
  /** Keep editing surfaces attached to their native views while inactive. */
  retainNativePanels?: boolean;
}

function TabPanel({
  active,
  onSelect,
  index,
  retainNativePanels,
  children,
}: React.PropsWithChildren<{
  active: boolean;
  onSelect: () => void;
  index: number;
  retainNativePanels: boolean;
}>) {
  const pendingReveal = useRef<(() => void)[]>([]);
  const reveal = useCallback(() => {
    if (active) return Promise.resolve();
    return new Promise<void>(resolve => {
      pendingReveal.current.push(resolve);
      onSelect();
    });
  }, [active, onSelect]);
  useLayoutEffect(() => {
    if (active) pendingReveal.current.splice(0).forEach(resolve => resolve());
  }, [active]);
  return (
    <RteAnchorRevealProvider reveal={reveal}>
      <View
        collapsable={false}
        testID={`rte-tab-panel-${index}`}
        pointerEvents={active ? 'auto' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.panel,
          !active &&
            (retainNativePanels ? styles.inactiveNativePanel : styles.hidden),
        ]}
      >
        {children}
      </View>
    </RteAnchorRevealProvider>
  );
}

export function TabsViewer({
  node,
  context,
  renderBlockNodes,
  activeIndex: controlledIndex,
  onSelect,
  titlePlaceholder,
  renderTitle,
  renderTitleAccessory,
  renderPanel,
  retainNativePanels = false,
}: TabsViewerProps) {
  // Web origin/release: apps/web-common/components-ui/lexical/nodes/tabs/
  // TabsContainerServerView.tsx:21-38. Saved activeTabIndex never determines initial output.
  const [localIndex, setActiveIndex] = useState(0);
  const activeIndex = controlledIndex ?? localIndex;
  const [measuredWidth, setMeasuredWidth] = useState<number>();
  const host = useRteHost();
  const widgetStyles = useDefaultWidgetStyles();
  const children = useMemo(() => node.children ?? [], [node.children]);
  // Preserve sibling indices even when a supplied structural child renders null.
  const panelChildren = useMemo(
    () =>
      new Map(
        children.flatMap(child =>
          (child.children ?? []).map(
            panel => [panel, withoutTabPlaceholders(panel.children)] as const,
          ),
        ),
      ),
    [children],
  );
  const contentWidth = measuredWidth ?? context.contentWidth;
  const childContext = { ...context, contentWidth };
  // Web: apps/web-common/components-ui/theme/hooks/useThemeLowerRank.ts:173-187
  // maps subtitleAndSection to title.secondary.
  const color = widgetStyles.sectionTitleColor ?? '#000000';
  return (
    <View
      testID="rte-tabs"
      style={getTabContainerStyle(node)}
      onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
    >
      <RteHostProvider value={{ ...host, contentWidth }}>
        {children.map((child, index) => {
          if (child.type === TAB_NODE.LIST) {
            return (
              <TabsTabList
                key={index}
                node={child}
                activeIndex={activeIndex}
                onSelect={onSelect ?? setActiveIndex}
                titlePlaceholder={titlePlaceholder}
                renderTitle={renderTitle}
                renderTitleAccessory={renderTitleAccessory}
                color={color}
                context={childContext}
                renderBlockNodes={renderBlockNodes}
              />
            );
          }
          if (child.type === TAB_NODE.CONTENT) {
            return (
              <View
                key={index}
                testID="rte-tabs-content"
                style={styles.content}
              >
                {(child.children ?? []).map((panel, panelIndex) => {
                  if (panel.type !== TAB_NODE.PANEL)
                    return renderBlockNodes(
                      withoutTabPlaceholders([panel]),
                      `tabs-content-${index}-${panelIndex}`,
                      childContext,
                    );
                  const active = panelIndex === activeIndex;
                  return (
                    <TabPanel
                      key={panelIndex}
                      active={active}
                      index={panelIndex}
                      retainNativePanels={retainNativePanels}
                      onSelect={() => (onSelect ?? setActiveIndex)(panelIndex)}
                    >
                      {/* RTE exception: all rich-text panels remain mounted for state and measurement.
                          Web TabsContentPanelServerView.tsx:35-39 hides rather than unmounts children;
                          there is no tab animation or deferred content gate in this embedded viewer. */}
                      {renderPanel
                        ? renderPanel(panel, panelIndex)
                        : renderBlockNodes(
                            panelChildren.get(panel),
                            `tabs-panel-${index}-${panelIndex}`,
                            childContext,
                          )}
                    </TabPanel>
                  );
                })}
              </View>
            );
          }
          return renderBlockNodes(
            withoutTabPlaceholders([child]),
            `tabs-child-${index}`,
            childContext,
          );
        })}
      </RteHostProvider>
    </View>
  );
}

// Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:455-470.
const styles = StyleSheet.create({
  content: { marginTop: 8 },
  panel: { minHeight: 70, position: 'relative' },
  // display:none can recreate Fabric text views with their original defaultValue.
  // Keep inactive editors laid out at the same width, outside normal flow;
  // their JS scopes, native text storage and selection must survive a tab switch.
  inactiveNativePanel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
  },
  hidden: { display: 'none' },
});
