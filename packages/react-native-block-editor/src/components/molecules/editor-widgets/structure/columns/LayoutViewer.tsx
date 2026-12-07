/**
 * LayoutViewer — 布局容器只读渲染器。
 */
import React, { useMemo } from 'react';
import { View } from 'react-native';

import { useRteWidget } from "../../../editor/runtime";
import { richTextStyles } from "../../../editor/styles";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";

import {
  WidgetCompactLayoutContext,
  WidgetFillColumnContext,
} from '../../shared/widgetCompactLayoutContext';
import { serializeColumnsNode } from '../structureTextSerialization';
import {
  type GetFilledColumnIndexes,
  parseTemplateColumns,
} from './columnLayout';
import { layoutStyles } from './styles';

interface LayoutViewerProps {
  context: RichTextRenderContext;
  isLast: boolean;
  node: RichTextNode;
  renderBlockNodes: RenderBlockNodes;
  getFilledColumnIndexes?: GetFilledColumnIndexes;
}

export function LayoutViewer({
  context,
  isLast,
  node,
  renderBlockNodes,
  getFilledColumnIndexes,
}: LayoutViewerProps) {
  const { presentationMode } = useRteWidget();
  const items = useMemo(
    () => serializeColumnsNode(node).children ?? [],
    [node],
  );
  const ratios = parseTemplateColumns(node.templateColumns, items.length);

  if (items.length === 0) {
    return null;
  }

  const isEditing = presentationMode === 'edit';
  const filledColumns = getFilledColumnIndexes?.(items);
  return (
    <View
      style={[
        layoutStyles.row,
        isEditing && layoutStyles.editRow,
        !isLast ? richTextStyles.blockSpacing : null,
      ]}
    >
      {items.map((item, index) => (
        <View
          key={`layout-item-${index}`}
          style={[
            layoutStyles.item,
            layoutStyles.itemPadding,
            // Web origin/release: lexical/theme/useRichTextTheme.ts:63,771-772.
            isEditing && layoutStyles.editItem,
            { flex: ratios[index] ?? 1 },
          ]}
        >
          <WidgetCompactLayoutContext.Provider value>
            <WidgetFillColumnContext.Provider
              value={filledColumns?.includes(index) ?? false}
            >
              {renderBlockNodes(item.children, `layout-${index}`, context)}
            </WidgetFillColumnContext.Provider>
          </WidgetCompactLayoutContext.Provider>
        </View>
      ))}
    </View>
  );
}
