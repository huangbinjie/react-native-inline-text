/**
 * TableViewer — 表格节点只读渲染器。
 * @author 黄斌杰
 * @date 2026-10-20
 *
 * ## 文件组织
 * - tableRendering.ts：逻辑网格、列宽和内容测量后的跨行布局。
 * - tableCellRendering.ts：单元格背景、垂直对齐和隐藏边框规则。
 * - TableCellBorders.tsx：各边独立线型；相邻边绘制在相同坐标以免双线。
 */
import { sum } from 'es-toolkit/math';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { richTextStyles } from "../../../editor/styles";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import { parseCssTextStyle } from "../../../editor/utils/textStyles";

import { useDefaultWidgetStyles } from '../../shared/defaultWidgetStyles';
import { WidgetCompactLayoutContext } from '../../shared/widgetCompactLayoutContext';
import { TableCellBorders } from './TableCellBorders';
import { getTableCellAppearance } from './tableCellRendering';
import {
  TABLE_CELL_PADDING,
  TABLE_OUTER_BORDER_WIDTH,
  buildTableGrid,
  getTableLayout,
  getTableRowHeights,
} from './tableRendering';

interface TableViewerProps {
  context: RichTextRenderContext;
  isLast: boolean;
  node: RichTextNode;
  renderBlockNodes: RenderBlockNodes;
}

export function TableViewer({
  context,
  isLast,
  node,
  renderBlockNodes,
}: TableViewerProps) {
  const widgetStyles = useDefaultWidgetStyles();
  const rows = useMemo(() => node.children ?? [], [node.children]);
  const grid = useMemo(() => buildTableGrid(rows), [rows]);
  const [availableWidth, setAvailableWidth] = useState(context.contentWidth);
  const [measurements, setMeasurements] = useState(new Map<string, number>());
  const measuredHeights = new Map(
    grid.cells.map(cell => {
      const { borders } = getTableCellAppearance(cell.node);
      return [
        cell.key,
        (measurements.get(cell.key) ?? 0) +
          TABLE_CELL_PADDING.vertical * 2 +
          (borders.top.width + borders.bottom.width) / 2,
      ];
    }),
  );
  const layout = getTableLayout(node, availableWidth, grid);
  const rowHeights = getTableRowHeights(rows, grid.cells, measuredHeights);
  const { backgroundColor: tableBackgroundColor, ...tableTextStyle } =
    parseCssTextStyle(node.style);
  const content = (
    <View
      testID="rte-table"
      style={{
        width: layout.tableWidth,
        height: sum(rowHeights) + TABLE_OUTER_BORDER_WIDTH,
        backgroundColor:
          node.backgroundColor ||
          tableBackgroundColor ||
          widgetStyles.surfaceColor,
      }}
    >
      {/* rowStriping is only a class/data marker on Web; release theme has no stripe CSS. */}
      {rows.map((_, index) => (
        <View
          key={index}
          testID={`rte-table-row-${index}`}
          style={{
            position: 'absolute',
            top: sum(rowHeights.slice(0, index)) + 1,
            height: rowHeights[index],
            width: '100%',
          }}
        />
      ))}
      {/* Rich text/media must stay mounted for measurement, including merged cells. */}
      {grid.cells.map(cell => {
        const appearance = getTableCellAppearance(cell.node);
        const width = sum(
          layout.columnWidths.slice(cell.column, cell.column + cell.colSpan),
        );
        const paddingTop =
          TABLE_CELL_PADDING.vertical + appearance.borders.top.width / 2;
        const paddingBottom =
          TABLE_CELL_PADDING.vertical + appearance.borders.bottom.width / 2;
        const paddingLeft =
          TABLE_CELL_PADDING.horizontal + appearance.borders.left.width / 2;
        const paddingRight =
          TABLE_CELL_PADDING.horizontal + appearance.borders.right.width / 2;
        const height = sum(rowHeights.slice(cell.row, cell.row + cell.rowSpan));
        const contentWidth = Math.max(0, width - paddingLeft - paddingRight);
        const freeHeight = Math.max(
          0,
          height -
            paddingTop -
            paddingBottom -
            (measurements.get(cell.key) ?? 0),
        );
        let contentTop = paddingTop;
        if (appearance.justifyContent === 'center')
          contentTop += freeHeight / 2;
        if (appearance.justifyContent === 'flex-end') contentTop += freeHeight;
        const cellContext = {
          ...context,
          contentWidth,
          defaultTextStyle: { ...context.defaultTextStyle, ...tableTextStyle },
        };
        return (
          <View
            key={cell.key}
            testID={`rte-table-cell-${cell.key}`}
            accessibilityRole={
              (cell.node.headerState ?? 0) > 0 ? 'columnheader' : undefined
            }
            style={{
              position: 'absolute',
              left: sum(layout.columnWidths.slice(0, cell.column)) + 1,
              top: sum(rowHeights.slice(0, cell.row)) + 1,
              width,
              height,
              backgroundColor: appearance.backgroundColor,
              justifyContent: appearance.justifyContent,
              paddingTop,
              paddingBottom,
              paddingLeft,
              paddingRight,
            }}
          >
            <View
              testID={`rte-table-content-${cell.key}`}
              onLayout={event => {
                // Absolute content has no height/bottom constraint: initial cell
                // height contains only padding, which would otherwise make Yoga
                // measure native Text with maxHeight=0 and prevent row growth.
                const height = event.nativeEvent.layout.height;
                setMeasurements(current => {
                  if (current.get(cell.key) === height) return current;
                  return new Map(current).set(cell.key, height);
                });
              }}
              style={[
                styles.content,
                { left: paddingLeft, top: contentTop, width: contentWidth },
              ]}
            >
              <WidgetCompactLayoutContext.Provider value>
                {renderBlockNodes(
                  cell.node.children,
                  `table-${cell.key}`,
                  cellContext,
                )}
              </WidgetCompactLayoutContext.Provider>
            </View>
            <TableCellBorders
              borders={appearance.borders}
              width={width}
              height={height}
            />
          </View>
        );
      })}
    </View>
  );
  return (
    <View
      testID="rte-table-host"
      onLayout={event => setAvailableWidth(event.nativeEvent.layout.width)}
      style={[styles.host, !isLast ? richTextStyles.blockSpacing : null]}
    >
      <View
        testID="rte-table-wrapper"
        style={{
          width: layout.wrapperWidth,
          maxWidth: '100%',
          alignSelf: layout.alignSelf,
        }}
      >
        {layout.tableWidth > layout.wrapperWidth ? (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="always"
            testID="rte-table-scroll"
            style={styles.scroll}
          >
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { width: '100%' },
  content: { position: 'absolute' },
  scroll: { flexGrow: 0 },
});
