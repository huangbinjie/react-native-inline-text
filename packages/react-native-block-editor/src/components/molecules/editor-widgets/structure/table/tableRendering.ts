/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Native table grid, column sizing and content-driven row heights.
 * Web: apps/web-common/components-ui/lexical/nodes/table/TableServerView.tsx:55-133.
 */
import { sum } from 'es-toolkit/math';

import type { RichTextNode } from "../../../editor/types";
import { parseLength } from "../../../editor/utils/common";

import { rteNodeAlignSelf } from '../../shared/rteNodePosition';

export const TABLE_DEFAULT_COLUMN_WIDTH = 75;
export const TABLE_OUTER_BORDER_WIDTH = 2;
export const TABLE_CELL_PADDING = { horizontal: 8, vertical: 6 };

export interface TableGridCell {
  node: RichTextNode;
  key: string;
  row: number;
  column: number;
  colSpan: number;
  rowSpan: number;
}

export function buildTableGrid(rows: RichTextNode[]) {
  const occupied: boolean[][] = rows.map(() => []);
  const cells: TableGridCell[] = [];
  let columnCount = 0;
  rows.forEach((row, rowIndex) => {
    let column = 0;
    (row.children ?? []).forEach((node, index) => {
      const colSpan = Math.max(1, node.colSpan ?? 1);
      const rowSpan = Math.min(
        Math.max(1, node.rowSpan ?? 1),
        rows.length - rowIndex,
      );
      while (occupied[rowIndex].slice(column, column + colSpan).some(Boolean))
        column += 1;
      cells.push({
        node,
        key: `${rowIndex}-${index}`,
        row: rowIndex,
        column,
        colSpan,
        rowSpan,
      });
      for (let r = rowIndex; r < rowIndex + rowSpan; r += 1) {
        for (let c = column; c < column + colSpan; c += 1)
          occupied[r][c] = true;
      }
      column += colSpan;
      columnCount = Math.max(columnCount, column);
    });
  });
  return { cells, columnCount };
}

export function resolveTableLength(
  value: string | number | null | undefined,
  available: number,
) {
  if (typeof value === 'number') return value;
  if (!value) return undefined;
  if (value.trim().endsWith('%'))
    return (Number.parseFloat(value) / 100) * available;
  return parseLength(value);
}

function getPreferredColumnWidths(
  grid: ReturnType<typeof buildTableGrid>,
  columnCount: number,
  innerWidth: number,
  colWidths?: number[],
  lockedColumnWidths?: boolean,
) {
  const total = sum(colWidths ?? []);
  const widths: Array<number | undefined> = Array.from(
    { length: columnCount },
    (_, index) => {
      if (total <= 0 || colWidths?.[index] === undefined) return undefined;
      return lockedColumnWidths
        ? colWidths[index]
        : (colWidths[index] / total) * innerWidth;
    },
  );
  // CSS fixed table layout consults first-row cells only after colgroup.
  // Web: TableCellServerView.tsx:45-50 (cellWidth > width > 75px).
  grid.cells
    .filter(cell => cell.row === 0)
    .forEach(cell => {
      const missing = Array.from(
        { length: cell.colSpan },
        (_, i) => cell.column + i,
      ).filter(index => widths[index] === undefined);
      if (!missing.length) return;
      const preferred =
        resolveTableLength(
          cell.node.cellWidth ||
            (cell.node.width ?? TABLE_DEFAULT_COLUMN_WIDTH),
          innerWidth,
        ) ?? TABLE_DEFAULT_COLUMN_WIDTH;
      const assigned = sum(
        widths
          .slice(cell.column, cell.column + cell.colSpan)
          .map(width => width ?? 0),
      );
      missing.forEach(index => {
        widths[index] =
          Math.max(TABLE_DEFAULT_COLUMN_WIDTH, preferred - assigned) /
          missing.length;
      });
    });
  return widths.map(width => width ?? TABLE_DEFAULT_COLUMN_WIDTH);
}

export function getTableLayout(
  node: RichTextNode,
  availableWidth: number,
  grid: ReturnType<typeof buildTableGrid>,
) {
  const colWidths = node.colWidths as number[] | undefined;
  const columnCount = Math.max(grid.columnCount, colWidths?.length ?? 0);
  const hasLockedColumns = node.lockedColumnWidths && !!colWidths?.length;
  const exactWidth = sum(colWidths ?? []) + TABLE_OUTER_BORDER_WIDTH;
  const explicitWidth = resolveTableLength(node.width, availableWidth);
  const intrinsicWidth =
    sum(
      getPreferredColumnWidths(
        grid,
        columnCount,
        Math.max(0, availableWidth - TABLE_OUTER_BORDER_WIDTH),
        colWidths,
        node.lockedColumnWidths,
      ),
    ) + TABLE_OUTER_BORDER_WIDTH;
  // Linked columns constrain the wrapper, but the <col> values remain pixels.
  const wrapperWidth = Math.max(
    0,
    Math.min(
      availableWidth,
      hasLockedColumns ? exactWidth : (explicitWidth ?? intrinsicWidth),
    ),
  );
  const requestedWidth =
    hasLockedColumns && !node.linkedColumns ? exactWidth : wrapperWidth;
  const innerWidth = Math.max(0, requestedWidth - TABLE_OUTER_BORDER_WIDTH);
  const preferredWidths = getPreferredColumnWidths(
    grid,
    columnCount,
    innerWidth,
    colWidths,
    node.lockedColumnWidths,
  );
  const preferredTotal = sum(preferredWidths);
  const extra = Math.max(0, innerWidth - preferredTotal);
  const resolvedWidths = preferredWidths.map(
    width =>
      width +
      (preferredTotal > 0
        ? (extra * width) / preferredTotal
        : extra / columnCount),
  );
  const tableWidth = Math.max(
    requestedWidth,
    sum(resolvedWidths) + TABLE_OUTER_BORDER_WIDTH,
  );
  const alignSelf = rteNodeAlignSelf(node) ?? 'flex-start';
  // Native floats retain block alignment; adjacent text cannot wrap around Views.
  return { columnWidths: resolvedWidths, wrapperWidth, tableWidth, alignSelf };
}

export function getTableRowHeights(
  rows: RichTextNode[],
  cells: TableGridCell[],
  measuredHeights: ReadonlyMap<string, number>,
) {
  // Row height is a minimum; overflowing text/media grows the row.
  // Web: apps/web-common/components-ui/lexical/nodes/table/TableRowServerView.tsx:18-20.
  const heights = rows.map(row => resolveTableLength(row.height, 0) || 0);
  cells
    .filter(cell => cell.rowSpan === 1)
    .forEach(cell => {
      heights[cell.row] = Math.max(
        heights[cell.row],
        measuredHeights.get(cell.key) ?? 0,
      );
    });
  cells
    .filter(cell => cell.rowSpan > 1)
    .forEach(cell => {
      const end = cell.row + cell.rowSpan;
      const deficit = Math.max(
        0,
        (measuredHeights.get(cell.key) ?? 0) -
          sum(heights.slice(cell.row, end)),
      );
      for (let row = cell.row; row < end; row += 1)
        heights[row] += deficit / cell.rowSpan;
    });
  return heights;
}
