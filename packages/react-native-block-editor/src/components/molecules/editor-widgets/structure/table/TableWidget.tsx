import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import TableLineSvg from "../../../../../assets/svgs/icons/editor/table_line.svg";
import { DownLineIcon } from "../../../../atoms/icons/DownLineIcon";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { DropdownDrawer } from "../../../dropdown-menu/DropdownDrawer";
import type { DropdownMenuItem } from "../../../dropdown-menu/types";
import { useRtePresentDrawer } from "../../../editor/RtePortal";
import {
  useBlockRegistryActions,
  useFocusedRegionId,
} from "../../../editor/core/context/EditorBlockRegistryContext";
import type { WidgetProps } from "../../../editor/core/registry/types";
import { createEditorBlockId } from "../../../editor/core/text/text-runs";
import {
  EditorBlockContent,
  type WidgetChangeOptions,
  createRteWidgetDefinition,
  useRteBlurMenuInput,
  useRteContentWidth,
  useRteEditContext,
  useRteRenderChildren,
  useRteViewContext,
  useRteWidget,
} from "../../../editor/runtime";
import { colors, sizes } from "../../../../../themes/appTheme";

import type { RichTextNode } from '../../../editor/types';
import { parseCssTextStyle } from '../../../editor/utils/textStyles';
import {
  useDefaultWidgetStyles,
  useWidgetInputStyle,
} from '../../shared/defaultWidgetStyles';
import { TableBackgroundDrawer } from './TableBackgroundDrawer';
import { TableCellBorders } from './TableCellBorders';
import { TableViewer } from './TableViewer';
import { createTableBlock } from './tableBuilder';
import { getTableCellMenu } from './tableCellMenu';
import { getTableCellAppearance } from './tableCellRendering';
import {
  TABLE_CELL_PADDING,
  buildTableGrid,
  getTableLayout,
  resolveTableLength,
} from './tableRendering';
import { getTableSelectionMenu } from './tableSelectionMenu';
import {
  buildTableSourceNodeFromBlock,
  getTableCellChildren,
  withTableRows,
} from './tableSerialization';
import { serializeTableWidgetToHtml } from './toHtml';
import type {
  EditorTableBlockData,
  EditorTableCell,
  EditorTableRow,
} from './types';

export type TableWidgetProps = WidgetProps<EditorTableBlockData> & {
  contentWidth?: number;
};

const DEFAULT_COL_COUNT = 2;
function getFocusedCell(
  focusedId: string | null,
  tableRuntimeId: string,
  rows: EditorTableRow[],
  colCount: number,
  tableId: string,
  virtualCellIds: Map<string, string>,
): { row: number; col: number } | null {
  if (!focusedId) return null;
  const prefix = `${tableRuntimeId}/cell-`;
  if (!focusedId.startsWith(prefix)) return null;

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    for (let colIndex = 0; colIndex < colCount; colIndex += 1) {
      const identity = getCellIdentity(
        tableId,
        row,
        rowIndex,
        colIndex,
        row?.cells[colIndex],
        virtualCellIds,
      );
      if (
        focusedId === `${prefix}${identity}` ||
        focusedId.startsWith(`${prefix}${identity}-`)
      ) {
        return { col: colIndex, row: rowIndex };
      }
    }
  }

  return null;
}

function getCellIdentity(
  tableId: string,
  row: EditorTableRow,
  rowIndex: number,
  colIndex: number,
  cell?: EditorTableCell,
  virtualCellIds?: Map<string, string>,
): string {
  if (cell?.id) return cell.id;
  const key = `${tableId}/${row.id}/${rowIndex}/${colIndex}`;
  const existing = virtualCellIds?.get(key);
  if (existing) return existing;
  const id = createEditorBlockId('table-cell');
  virtualCellIds?.set(key, id);
  return id;
}

export function TableWidget({
  data,
  updateData,
  runtime,
  contentWidth = 320,
}: TableWidgetProps) {
  const widgetStyles = useDefaultWidgetStyles();
  const defaultTextStyle = useWidgetInputStyle();
  const { blurFocusedInput } = useBlockRegistryActions();
  const focusedId = useFocusedRegionId(id =>
    id.startsWith(`${runtime.blockId}/cell-`),
  );
  const blurMenuInput = useRteBlurMenuInput() ?? blurFocusedInput;
  const presentDrawer = useRtePresentDrawer();
  const virtualCellIds = useMemo(() => new Map<string, string>(), []);
  const [cellHeights, setCellHeights] = useState(new Map<string, number>());
  const [cellMenu, setCellMenu] = useState<{
    items: (DropdownMenuItem | null)[];
    visible: boolean;
  }>();
  useEffect(() => {
    // The parent selection frame also handles this tap. Release its keyboard
    // receiver after the touch has finished and the drawer is open.
    if (cellMenu?.visible) blurMenuInput();
  }, [blurMenuInput, cellMenu?.visible]);
  const rows = data.rows;
  const colCount =
    rows.reduce((max, row) => Math.max(max, row.cells.length), 0) ||
    DEFAULT_COL_COUNT;

  const focusedCell = useMemo(
    () =>
      getFocusedCell(
        focusedId,
        runtime.blockId,
        rows,
        colCount,
        runtime.blockId,
        virtualCellIds,
      ),
    [colCount, focusedId, rows, runtime.blockId, virtualCellIds],
  );

  const emitRows = useCallback(
    (
      next: EditorTableRow[] | ((rows: EditorTableRow[]) => EditorTableRow[]),
      options?: WidgetChangeOptions,
    ) => {
      updateData(current => {
        const nextRows = typeof next === 'function' ? next(current.rows) : next;
        return withTableRows(current, nextRows);
      }, options);
    },
    [updateData],
  );
  const emitCell = (
    rowIndex: number,
    colIndex: number,
    children: RichTextNode[],
    options: WidgetChangeOptions,
  ) => {
    const rowId = rows[rowIndex].id;
    const identity = getCellIdentity(
      runtime.blockId,
      rows[rowIndex],
      rowIndex,
      colIndex,
      rows[rowIndex].cells[colIndex],
      virtualCellIds,
    );
    const readText = (node: RichTextNode): string =>
      typeof node.text === 'string'
        ? node.text
        : (node.children ?? []).map(readText).join('');
    emitRows(
      currentRows =>
        currentRows.map(row => {
          if (row.id !== rowId) return row;
          const cells = [...row.cells];
          cells[colIndex] = {
            ...(cells[colIndex] ?? { id: identity, text: '' }),
            html: undefined,
            children,
            text: children.map(readText).join('\n'),
          };
          return { ...row, cells };
        }),
      options,
    );
  };

  const sourceNode = useMemo(
    () =>
      buildTableSourceNodeFromBlock({
        id: runtime.blockId,
        widgetKey: 'table',
        data,
      }),
    [data, runtime.blockId],
  );
  const layout = getTableLayout(
    sourceNode,
    contentWidth,
    buildTableGrid(sourceNode.children ?? []),
  );
  const { backgroundColor: tableBackgroundColor, textStyle: tableTextStyle } =
    useMemo(() => {
      const { backgroundColor, ...textStyle } = parseCssTextStyle(
        sourceNode.style,
      );
      return {
        backgroundColor,
        textStyle: { ...defaultTextStyle, ...textStyle },
      };
    }, [defaultTextStyle, sourceNode.style]);

  const content = (
    <View
      testID="rte-table-edit"
      style={[
        styles.tableWrap,
        {
          width: layout.tableWidth,
          alignSelf: layout.alignSelf,
          backgroundColor:
            sourceNode.backgroundColor ||
            tableBackgroundColor ||
            widgetStyles.surfaceColor,
        },
      ]}
    >
      {rows.map((row, rowIndex) => {
        return (
          <View
            key={row.id}
            testID={`rte-table-edit-row-${rowIndex}`}
            style={[
              styles.row,
              { minHeight: resolveTableLength(row.sourceNode?.height, 0) },
            ]}
          >
            {Array.from({ length: colCount }, (_, colIndex) => {
              const cell = row.cells[colIndex];
              const cellId = getCellIdentity(
                runtime.blockId,
                row,
                rowIndex,
                colIndex,
                cell,
                virtualCellIds,
              );
              const renderCell = cell ?? { id: cellId, text: '' };
              const appearance = getTableCellAppearance(cell?.sourceNode ?? {});
              const width = layout.columnWidths[colIndex];
              const showCellMenu =
                focusedCell?.row === rowIndex && focusedCell.col === colIndex;

              return (
                <View
                  key={cellId}
                  testID={`rte-table-edit-cell-${rowIndex}-${colIndex}`}
                  accessibilityRole={
                    (cell?.sourceNode?.headerState ?? 0) > 0
                      ? 'columnheader'
                      : undefined
                  }
                  onLayout={event => {
                    const height = event.nativeEvent.layout.height;
                    setCellHeights(current => {
                      if (current.get(cellId) === height) return current;
                      return new Map(current).set(cellId, height);
                    });
                  }}
                  style={[
                    styles.cell,
                    {
                      width,
                      backgroundColor: appearance.backgroundColor,
                      justifyContent: appearance.justifyContent,
                      paddingTop:
                        TABLE_CELL_PADDING.vertical +
                        appearance.borders.top.width / 2,
                      paddingBottom:
                        TABLE_CELL_PADDING.vertical +
                        appearance.borders.bottom.width / 2,
                      paddingLeft:
                        TABLE_CELL_PADDING.horizontal +
                        appearance.borders.left.width / 2,
                      paddingRight:
                        TABLE_CELL_PADDING.horizontal +
                        appearance.borders.right.width / 2,
                    },
                  ]}
                >
                  <View style={styles.cellContent}>
                    <View style={styles.cellInput}>
                      <EditorBlockContent
                        id={`${runtime.blockId}/cell-${cellId}`}
                        focusKey={`${runtime.blockId}/cell-${rowIndex}-${colIndex}`}
                        nodes={getTableCellChildren(renderCell)}
                        defaultTextStyle={tableTextStyle}
                        onChange={(children, options) =>
                          emitCell(rowIndex, colIndex, children, options)
                        }
                      />
                    </View>
                    {showCellMenu && (
                      <AppPressable
                        accessibilityRole="button"
                        accessibilityLabel={`Cell row ${rowIndex + 1}, column ${colIndex + 1} actions`}
                        onPress={() => {
                          setCellMenu({
                            visible: true,
                            items: getTableCellMenu({
                              data,
                              rowIndex,
                              colIndex,
                              columnWidths: layout.columnWidths,
                              availableWidth: contentWidth,
                              update: updateData,
                              editBackgroundColor: presentDrawer
                                ? (initialColor, update) =>
                                    presentDrawer(props => (
                                      <TableBackgroundDrawer
                                        {...props}
                                        initialColor={initialColor}
                                        update={update}
                                      />
                                    ))
                                : undefined,
                            }),
                          });
                        }}
                        style={styles.cellMenuTrigger}
                      >
                        <DownLineIcon size={16} />
                      </AppPressable>
                    )}
                  </View>
                  <TableCellBorders
                    borders={appearance.borders}
                    width={width}
                    height={cellHeights.get(cellId) ?? 0}
                  />
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
  const closeCellMenu = () =>
    setCellMenu(current => current && { ...current, visible: false });
  return (
    <>
      {layout.tableWidth > layout.wrapperWidth ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          style={{
            width: layout.wrapperWidth,
            alignSelf: layout.alignSelf,
            flexGrow: 0,
          }}
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
      {cellMenu && (
        <DropdownDrawer
          title="Cell actions"
          height="65%"
          visible={cellMenu.visible}
          onClose={closeCellMenu}
          items={cellMenu.items}
          itemNumberOfLines={1}
          loadingKey={null}
          showIconSlot={false}
          onItemPress={item => {
            closeCellMenu();
            void item.onPress?.(item);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  tableWrap: {
    backgroundColor: colors.white.a100,
    overflow: 'visible',
    padding: 1,
  },
  cell: { minHeight: 34 },
  row: {
    flexDirection: 'row',
  },
  cellContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: sizes.xs,
  },
  cellInput: { flex: 1, minWidth: 0 },
  cellMenuTrigger: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.lg,
    height: sizes.lg,
    borderRadius: sizes.xs,
    backgroundColor: colors.shades[100],
  },
});

function TableWidgetView() {
  const { node, isLast } = useRteWidget();
  const context = useRteViewContext();
  const { renderBlockChildren } = useRteRenderChildren();
  return (
    <TableViewer
      node={node}
      isLast={isLast}
      context={context}
      renderBlockNodes={renderBlockChildren!}
    />
  );
}
function TableWidgetEdit() {
  const edit = useRteEditContext<EditorTableBlockData>();
  const width = useRteContentWidth();
  return <TableWidget {...edit} contentWidth={width} />;
}
function TableWidgetComponent() {
  const { mode } = useRteWidget();
  switch (mode) {
    case 'edit':
      return <TableWidgetEdit />;
    case 'view':
      return <TableWidgetView />;
  }
}
export const tableWidgetDefinition =
  createRteWidgetDefinition<EditorTableBlockData>({
    key: 'table',
    isDecorator: false,
    wireType: 'katana-table',
    wireTypes: ['katana-table', 'table'],
    decode: node => createTableBlock(node).data,
    encode: data =>
      buildTableSourceNodeFromBlock({
        id: 'table',
        widgetKey: 'table',
        data,
      }),
    component: TableWidgetComponent,
    selectionMenu: getTableSelectionMenu,
    toHtml: serializeTableWidgetToHtml,
    insert: {
      key: 'table',
      group: 'tools',
      order: 80,
      description: 'Insert a data table',
      devOnly: false,
      icon: TableLineSvg,
      label: 'Table',
      sourceNode: {
        children: [
          {
            children: [
              { children: [], type: 'katana-table-cell' },
              { children: [], type: 'katana-table-cell' },
            ],
            type: 'katana-table-row',
          },
          {
            children: [
              { children: [], type: 'katana-table-cell' },
              { children: [], type: 'katana-table-cell' },
            ],
            type: 'katana-table-row',
          },
        ],
        type: 'katana-table',
        width: '100%',
      },
    },
  });
