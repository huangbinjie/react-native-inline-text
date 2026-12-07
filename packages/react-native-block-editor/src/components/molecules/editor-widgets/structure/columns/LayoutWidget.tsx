/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Column child documents sharing the parent's history and save runtime.
 */
import React from 'react';
import { View } from 'react-native';

import ColumnLineSvg from "../../../../../assets/svgs/icons/editor/column_line.svg";

import {
  EditorBlockContent,
  type RteBusinessWidgetData,
  type WidgetChangeOptions,
  createRteWidgetDefinition,
  useRteEditContext,
  useRteRenderChildren,
  useRteViewContext,
  useRteWidget,
} from '../../../editor/runtime';
import type { RichTextNode } from '../../../editor/types';
import { useWidgetInputStyle } from '../../shared/defaultWidgetStyles';
import { decodeSourceNode } from '../../shared/sourceNode';
import { WidgetFillColumnContext } from '../../shared/widgetCompactLayoutContext';
import { serializeEmbedWidgetToHtml } from '../embed/toHtml';
import {
  serializeColumnsNode,
  serializeStructureText,
} from '../structureTextSerialization';
import { LayoutViewer } from './LayoutViewer';
import {
  type GetFilledColumnIndexes,
  parseTemplateColumns,
} from './columnLayout';
import { getColumnsSelectionMenu } from './columnsSelectionMenu';
import { layoutStyles } from './styles';

export function getLayoutColumnBlockId(blockId: string, index: number) {
  return `layout-${blockId}-col-${index}`;
}
export function LayoutWidget({
  blockId,
  node,
  onChangeSourceNode,
  getFilledColumnIndexes,
}: {
  blockId: string;
  node: RichTextNode;
  getFilledColumnIndexes?: GetFilledColumnIndexes;
  onChangeSourceNode?: (
    update: RichTextNode | ((current: RichTextNode) => RichTextNode),
    options?: WidgetChangeOptions,
  ) => void;
}) {
  const textStyle = useWidgetInputStyle();
  const items = node.children?.map(serializeStructureText) ?? [];
  const ratios = parseTemplateColumns(node.templateColumns, items.length);
  const filledColumns = getFilledColumnIndexes?.(items);
  return (
    <View style={[layoutStyles.row, layoutStyles.editRow]}>
      {items.map((item, index) => {
        const children = item.children ?? [];
        const fill = filledColumns?.includes(index) ?? false;
        return (
          <View
            key={index}
            style={[
              layoutStyles.item,
              layoutStyles.editItem,
              { flex: ratios[index] ?? 1 },
            ]}
          >
            <WidgetFillColumnContext.Provider value={fill}>
              <EditorBlockContent
                id={getLayoutColumnBlockId(blockId, index)}
                nodes={children}
                backgroundContainerStyle={[
                  layoutStyles.fillCell,
                  layoutStyles.itemPadding,
                ]}
                fillSingleBlock={fill}
                sortable
                defaultTextStyle={textStyle}
                onChange={(children, options) =>
                  onChangeSourceNode?.(
                    current => ({
                      ...current,
                      children: current.children?.map((child, i) =>
                        i === index
                          ? { ...child, html: undefined, children }
                          : child,
                      ),
                    }),
                    options,
                  )
                }
              />
            </WidgetFillColumnContext.Provider>
          </View>
        );
      })}
    </View>
  );
}
function LayoutWidgetEdit({
  getFilledColumnIndexes,
}: {
  getFilledColumnIndexes?: GetFilledColumnIndexes;
}) {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  return (
    <LayoutWidget
      blockId={edit.runtime.blockId}
      node={edit.data.sourceNode}
      getFilledColumnIndexes={getFilledColumnIndexes}
      onChangeSourceNode={(next, options) =>
        edit.updateData(
          current => ({
            ...current,
            sourceNode:
              typeof next === 'function' ? next(current.sourceNode) : next,
          }),
          options,
        )
      }
    />
  );
}
function LayoutWidgetView({
  getFilledColumnIndexes,
}: {
  getFilledColumnIndexes?: GetFilledColumnIndexes;
}) {
  const { node, isLast } = useRteWidget();
  const context = useRteViewContext();
  const { renderBlockChildren } = useRteRenderChildren();
  return (
    <LayoutViewer
      node={node}
      isLast={isLast}
      context={context}
      renderBlockNodes={renderBlockChildren!}
      getFilledColumnIndexes={getFilledColumnIndexes}
    />
  );
}
export function createColumnsWidgetDefinition(
  getFilledColumnIndexes?: GetFilledColumnIndexes,
) {
  function LayoutWidgetComponent() {
    const { mode } = useRteWidget();
    return mode === 'edit' ? (
      <LayoutWidgetEdit getFilledColumnIndexes={getFilledColumnIndexes} />
    ) : (
      <LayoutWidgetView getFilledColumnIndexes={getFilledColumnIndexes} />
    );
  }
  return createRteWidgetDefinition({
    key: 'columns',
    wireType: 'layout-container',
    decode: decodeSourceNode,
    encode: data => serializeColumnsNode(data.sourceNode),
    component: LayoutWidgetComponent,
    selectionMenu: context => getColumnsSelectionMenu(context),
    toHtml: serializeEmbedWidgetToHtml,
    insert: {
      key: 'column',
      group: 'tools',
      order: 90,
      description: 'Choose a column layout',
      devOnly: false,
      icon: ColumnLineSvg,
      label: 'Columns',
      children: [
        {
          key: 'column:2-equal',
          description: 'Two columns with equal width',
          icon: ColumnLineSvg,
          label: '2 columns (equal width)',
          sourceNode: createLayoutSourceNode('1fr 1fr', 2),
        },
        {
          key: 'column:2-25-75',
          description: 'A narrow column beside a wide column',
          icon: ColumnLineSvg,
          label: '2 columns (25% - 75%)',
          sourceNode: createLayoutSourceNode('1fr 3fr', 2),
        },
        {
          key: 'column:2-75-25',
          description: 'A wide column beside a narrow column',
          icon: ColumnLineSvg,
          label: '2 columns (75% - 25%)',
          sourceNode: createLayoutSourceNode('3fr 1fr', 2),
        },
        {
          key: 'column:3-equal',
          description: 'Three columns with equal width',
          icon: ColumnLineSvg,
          label: '3 columns (equal width)',
          sourceNode: createLayoutSourceNode('1fr 1fr 1fr', 3),
        },
        {
          key: 'column:3-25-50-25',
          description: 'A wide center column with two narrow sides',
          icon: ColumnLineSvg,
          label: '3 columns (25% - 50% - 25%)',
          sourceNode: createLayoutSourceNode('1fr 2fr 1fr', 3),
        },
        {
          key: 'column:4-equal',
          description: 'Four columns with equal width',
          icon: ColumnLineSvg,
          label: '4 columns (equal width)',
          sourceNode: createLayoutSourceNode('1fr 1fr 1fr 1fr', 4),
        },
      ],
    },
  });
}

export const columnsWidgetDefinition = createColumnsWidgetDefinition();

function createLayoutSourceNode(
  templateColumns: string,
  columnCount: number,
): RichTextNode {
  return {
    children: Array.from({ length: columnCount }, () => ({
      children: [],
      html: '',
      type: 'layout-item',
    })),
    templateColumns,
    type: 'layout-container',
  };
}
