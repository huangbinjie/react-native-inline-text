/**
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Table cell menu and its row, column, border and header edits.
 */
import { sum } from 'es-toolkit';

import type { DropdownMenuItem } from "../../../dropdown-menu/types";
import { createEditorBlockId } from "../../../editor/core/text/text-runs";
import { isRecord } from "../../../editor/utils/common";

import { TABLE_BORDER_SIDES } from './tableCellRendering';
import { TABLE_OUTER_BORDER_WIDTH } from './tableRendering';
import { withTableRows } from './tableSerialization';
import type {
  EditorTableBlockData,
  EditorTableCell,
  EditorTableRow,
} from './types';

// Web origin/release: apps/web-common/components-ui/lexical/constants/table/MaximumNumberOfColumns.ts:1.
const MAX_COLUMNS = 10;
// Lexical TableCellHeaderStates, used by row/column header actions on Web.
const HEADER = { row: 1, column: 2 } as const;

function makeEmptyCell(): EditorTableCell {
  return { id: createEditorBlockId('table-cell'), text: '' };
}

function spliceCopy<T>(
  items: T[],
  index: number,
  deleteCount: number,
  ...insert: T[]
) {
  const next = [...items];
  next.splice(index, deleteCount, ...insert);
  return next;
}

export function getTableCellMenu({
  data,
  rowIndex,
  colIndex,
  columnWidths,
  availableWidth,
  update,
  editBackgroundColor,
}: {
  data: EditorTableBlockData;
  rowIndex: number;
  colIndex: number;
  columnWidths: number[];
  availableWidth: number;
  editBackgroundColor?: (
    initialColor: string | null,
    apply: (color: string | null) => void,
  ) => void;
  update(
    updater: (current: EditorTableBlockData) => EditorTableBlockData,
  ): void;
}): (DropdownMenuItem | null)[] {
  const { rows, colCount } = data;
  const cell = rows[rowIndex].cells[colIndex];
  // The native editor uses a rectangular grid; never shift coordinates in an imported merged grid.
  const merged = rows.some(row =>
    row.cells.some(
      ({ sourceNode }) =>
        (sourceNode?.colSpan ?? 1) > 1 || (sourceNode?.rowSpan ?? 1) > 1,
    ),
  );

  function changeCellBorders(hide: boolean) {
    // Web: plugin/float/tableToolbar/cell/menus/border/TableCellBorderOptions.tsx:61–103.
    // The adjoining cell paints the same edge. Apply the corresponding side in the same edit.
    const edges = [
      { row: rowIndex - 1, col: colIndex, side: 'bottom' },
      { row: rowIndex + 1, col: colIndex, side: 'top' },
      { row: rowIndex, col: colIndex - 1, side: 'right' },
      { row: rowIndex, col: colIndex + 1, side: 'left' },
    ] as const;
    update(current =>
      withTableRows(
        current,
        current.rows.map((row, r) => ({
          ...row,
          cells: row.cells.map((item, c) => {
            if (r === rowIndex && c === colIndex)
              return {
                ...item,
                sourceNode: { ...item.sourceNode, hideBorder: hide },
              };
            const edge = edges.find(
              target => target.row === r && target.col === c,
            );
            if (!edge) return item;
            const border = item.sourceNode?.hideBorder;
            const sides = isRecord(border)
              ? border
              : Object.fromEntries(
                  TABLE_BORDER_SIDES.map(side => [side, border === true]),
                );
            return {
              ...item,
              sourceNode: {
                ...item.sourceNode,
                hideBorder: { ...sides, [edge.side]: hide },
              },
            };
          }),
        })),
      ),
    );
  }

  function insertRow(index: number) {
    update(current => {
      const row: EditorTableRow = {
        id: createEditorBlockId('table-row'),
        cells: Array.from({ length: current.colCount }, makeEmptyCell),
      };
      return withTableRows(current, spliceCopy(current.rows, index, 0, row));
    });
  }

  function changeColumns(index: number, remove: boolean) {
    update(current => {
      const node = current.sourceNode;
      const widths = remove
        ? spliceCopy(columnWidths, index, 1)
        : spliceCopy(columnWidths, index, 0, columnWidths[colIndex]);
      // Linked columns share the original width. Independent fixed columns retain their pixel widths.
      const independent =
        node.lockedColumnWidths && node.linkedColumns === false;
      const total = sum(widths);
      const previousTotal = sum(columnWidths);
      const colWidths = independent
        ? widths
        : widths.map(width => (width * previousTotal) / total);
      const width = independent
        ? `${Math.min(100, ((total + TABLE_OUTER_BORDER_WIDTH) / availableWidth) * 100)}%`
        : current.width;
      const nextRows = current.rows.map(row => ({
        ...row,
        cells: remove
          ? spliceCopy(row.cells, index, 1)
          : spliceCopy(row.cells, index, 0, makeEmptyCell()),
      }));
      return withTableRows({ ...current, width }, nextRows, {
        ...node,
        colWidths,
      });
    });
  }

  const headerItem = (axis: keyof typeof HEADER): DropdownMenuItem => {
    const mask = HEADER[axis];
    const hasHeader = ((cell?.sourceNode?.headerState ?? 0) & mask) !== 0;
    return {
      title: `${hasHeader ? 'Remove' : 'Add'} ${axis} header`,
      disabled: merged || !cell,
      onPress: () =>
        update(current =>
          withTableRows(
            current,
            current.rows.map((row, r) => ({
              ...row,
              cells: row.cells.map((item, c) => {
                if (axis === 'row' ? r !== rowIndex : c !== colIndex)
                  return item;
                const state = item.sourceNode?.headerState ?? 0;
                return {
                  ...item,
                  sourceNode: {
                    ...item.sourceNode,
                    headerState: hasHeader ? state & ~mask : state | mask,
                  },
                };
              }),
            })),
          ),
        ),
    };
  };

  // Web: plugin/float/tableToolbar/cell/TableCellToolbar.tsx:40–64.
  return [
    ...(cell && editBackgroundColor
      ? [
          {
            title: 'Background color',
            onPress: () =>
              editBackgroundColor(
                cell.sourceNode?.backgroundColor ?? null,
                backgroundColor => {
                  const rowId = rows[rowIndex].id;
                  update(current =>
                    withTableRows(
                      current,
                      current.rows.map(row =>
                        row.id === rowId
                          ? {
                              ...row,
                              cells: row.cells.map(item =>
                                item.id === cell.id
                                  ? {
                                      ...item,
                                      sourceNode: {
                                        ...item.sourceNode,
                                        backgroundColor,
                                      },
                                    }
                                  : item,
                              ),
                            }
                          : row,
                      ),
                    ),
                  );
                },
              ),
          },
          null,
        ]
      : []),
    {
      title: 'Show cell border',
      disabled: merged || !cell,
      onPress: () => changeCellBorders(false),
    },
    {
      title: 'Hide cell border',
      disabled: merged || !cell,
      onPress: () => changeCellBorders(true),
    },
    null,
    {
      title: 'Insert column on left',
      disabled: merged || colCount >= MAX_COLUMNS,
      onPress: () => changeColumns(colIndex, false),
    },
    {
      title: 'Insert column on right',
      disabled: merged || colCount >= MAX_COLUMNS,
      onPress: () => changeColumns(colIndex + 1, false),
    },
    null,
    {
      title: 'Insert row above',
      disabled: merged,
      onPress: () => insertRow(rowIndex),
    },
    {
      title: 'Insert row below',
      disabled: merged,
      onPress: () => insertRow(rowIndex + 1),
    },
    null,
    {
      title: 'Delete column',
      tone: 'danger',
      disabled: merged || colCount <= 1,
      onPress: () => changeColumns(colIndex, true),
    },
    {
      title: 'Delete row',
      tone: 'danger',
      disabled: merged || rows.length <= 1,
      onPress: () => {
        update(current =>
          withTableRows(current, spliceCopy(current.rows, rowIndex, 1)),
        );
      },
    },
    null,
    headerItem('row'),
    headerItem('column'),
  ];
}
