/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Web-compatible Tabs insertion, editing and read-only rendering.
 *
 * ## 文件组织
 * - TabsViewer.tsx: 容器、面板显隐与递归内容。
 * - TabsTabList.tsx / TabTitle.tsx: 横向标题交互及富文本字体。
 * - tabRendering.ts: 节点常量、占位过滤与原生对齐。
 * - tabEditing.ts: Web 默认结构与标题/面板成对增删、移动。
 * - TabsEditor.tsx: 内嵌标题/正文输入与结构操作。
 */
import React from 'react';

import TabsLineSvg from "../../../../../assets/svgs/icons/editor/tabs_line.svg";
import AddLineSvg from "../../../../../assets/svgs/icons/system/add_line.svg";
import {
  createRteWidgetDefinition,
  getDefaultSelectionMenu,
  useRteRenderChildren,
  useRteViewContext,
  useRteWidget,
} from "../../../editor/runtime";

import { TabsEditor } from './TabsEditor';
import { TabsViewer } from './TabsViewer';
import { createTabsNode, getTabParts, insertTab } from './tabEditing';
import { TAB_NODE } from './tabRendering';
import { serializeTabsWidgetToHtml } from './toHtml';

function TabsView() {
  const { node } = useRteWidget();
  const context = useRteViewContext();
  const { renderBlockChildren } = useRteRenderChildren();
  return (
    <TabsViewer
      node={node}
      context={context}
      renderBlockNodes={renderBlockChildren!}
    />
  );
}

export function TabsWidget() {
  const { mode } = useRteWidget();
  switch (mode) {
    case 'edit':
      return <TabsEditor />;
    case 'view':
      return <TabsView />;
  }
}

export const tabsWidgetDefinition = createRteWidgetDefinition({
  key: 'tabs',
  wireType: TAB_NODE.CONTAINER,
  component: TabsWidget,
  toHtml: serializeTabsWidgetToHtml,
  selectionMenu: context => [
    {
      key: 'new-tab',
      label: 'New tab',
      icon: AddLineSvg,
      // Web origin/release: lexical/plugin/tabs/float/NewTabControl.tsx:29–50.
      onPress: () => {
        context.updateData(current => {
          const { sourceNode } = current;
          const next = insertTab(
            sourceNode,
            getTabParts(sourceNode).titles.length,
          );
          return next === sourceNode
            ? current
            : { ...current, sourceNode: next };
        });
      },
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ],
  insert: {
    key: TAB_NODE.CONTAINER,
    group: 'tools',
    order: 70,
    description: 'Insert a tabs container',
    devOnly: false,
    icon: TabsLineSvg,
    label: 'Tabs',
    sourceNode: createTabsNode(),
  },
});
