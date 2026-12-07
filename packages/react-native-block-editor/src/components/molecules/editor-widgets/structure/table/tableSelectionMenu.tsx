/**
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Whole-table formatting actions for the RTE block menu.
 */
import { sum } from 'es-toolkit';

import DistributeHorizontalSvg from "../../../../../assets/svgs/icons/design/distribute_spacing_horizontal_line.svg";
import DistributeVerticalSvg from "../../../../../assets/svgs/icons/design/distribute_spacing_vertical_line.svg";
import AlignSvg from "../../../../../assets/svgs/icons/editor/align_left_line.svg";
import SizeSvg from "../../../../../assets/svgs/icons/editor/font_size_line.svg";
import PaintSvg from "../../../../../assets/svgs/icons/editor/paint_line.svg";
import LinkSvg from "../../../../../assets/svgs/icons/file/link_line.svg";
import LockSvg from "../../../../../assets/svgs/icons/system/lock_line.svg";
import {
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";

import { TableBackgroundDrawer } from './TableBackgroundDrawer';
import {
  TABLE_OUTER_BORDER_WIDTH,
  buildTableGrid,
  getTableLayout,
} from './tableRendering';
import { withTableRows } from './tableSerialization';
import type { EditorTableBlockData } from './types';

// Web origin/release: apps/web-common/components-ui/lexical/plugin/float/tableToolbar/
// table/TableToolbar.tsx:26–74, menus/TableSizeMenu.tsx:64–73,127–185 and
// actions/TableLockColumnWidthsCta.tsx:168–210.
export function getTableSelectionMenu(
  context: WidgetMenuContext<EditorTableBlockData>,
): WidgetMenuItem[] {
  const data = context.getData();
  if (!data) return [];

  const { sourceNode: node, colCount, width = '100%' } = data;
  const { t, updateData, presentDrawer } = context;
  const available = context.contentWidth ?? 0;
  const linked = node.linkedColumns !== false;
  const locked = node.lockedColumnWidths === true;
  const position = node.position ?? 'left';
  const getWidths = (current: EditorTableBlockData) =>
    getTableLayout(
      current.sourceNode,
      available,
      buildTableGrid(current.sourceNode.children ?? []),
    ).columnWidths;

  return [
    {
      key: 'table-size',
      label: 'Size',
      icon: SizeSvg,
      children: [
        { value: '50%', label: t('event:Small50Percent') },
        { value: '100%', label: t('event:FillContainer100Percent') },
      ].map(({ value, label }) => ({
        key: value,
        label,
        checked: value === width,
        onPress: () => {
          updateData(current => {
            const widths = available > 0 ? getWidths(current) : undefined;
            const total = sum(widths ?? []);
            const innerWidth =
              (parseFloat(value) / 100) * available - TABLE_OUTER_BORDER_WIDTH;
            const colWidths =
              widths && total > 0 && innerWidth > 0
                ? widths.map(col => (col * innerWidth) / total)
                : current.sourceNode.colWidths;
            return {
              ...current,
              width: value,
              sourceNode: { ...current.sourceNode, width: value, colWidths },
            };
          });
        },
      })),
    },
    ...(width.endsWith('%') && parseFloat(width) >= 99.5
      ? []
      : [
          {
            key: 'table-alignment',
            label: 'Align table',
            icon: AlignSvg,
            children: [
              { value: 'left', label: 'Align left' },
              { value: 'center', label: 'Align center' },
              { value: 'right', label: 'Align right' },
            ].map(({ value, label }) => ({
              key: value,
              label,
              checked: position === value || position === `float-${value}`,
              onPress: () => {
                updateData(current => ({
                  ...current,
                  sourceNode: { ...current.sourceNode, position: value },
                }));
              },
            })),
          },
        ]),
    {
      key: 'table-distribute-spacing',
      label: 'Distribute spacing',
      icon: DistributeHorizontalSvg,
      // Web: table/menus/TableDistributeSpacingMenu.tsx:109–163.
      children: [
        {
          key: 'horizontal',
          label: 'Distribute horizontal spacing',
          icon: DistributeHorizontalSvg,
          disabled: available <= 0,
          onPress: () => {
            updateData(current => {
              const widths = getWidths(current);
              if (!widths.length) return current;
              const equalWidth = sum(widths) / widths.length;
              const rows = current.rows.map(row => ({
                ...row,
                cells: row.cells.map(cell => ({
                  ...cell,
                  sourceNode: {
                    ...cell.sourceNode,
                    cellWidth: `${(((cell.sourceNode?.colSpan ?? 1) * 100) / widths.length).toFixed(2)}%`,
                  },
                })),
              }));
              return withTableRows(current, rows, {
                ...current.sourceNode,
                colWidths: widths.map(() => equalWidth),
              });
            });
          },
        },
        {
          key: 'vertical',
          label: 'Distribute vertical spacing',
          icon: DistributeVerticalSvg,
          disabled: !context.measureBlockHeight,
          onPress: () => {
            context.measureBlockHeight?.(height => {
              if (height <= TABLE_OUTER_BORDER_WIDTH) return;
              updateData(current => {
                if (!current.rows.length) return current;
                const rowHeight =
                  (height - TABLE_OUTER_BORDER_WIDTH) / current.rows.length;
                return withTableRows(
                  current,
                  current.rows.map(row => ({
                    ...row,
                    sourceNode: { ...row.sourceNode, height: rowHeight },
                  })),
                );
              });
            });
          },
        },
      ],
    },
    {
      key: 'table-linked-columns',
      label: t(
        linked ? 'event:LinkedColumnWidths' : 'event:IndependentColumnWidths',
      ),
      icon: LinkSvg,
      checked: linked,
      disabled: colCount < 2,
      onPress: () => {
        updateData(current => ({
          ...current,
          sourceNode: {
            ...current.sourceNode,
            linkedColumns: current.sourceNode.linkedColumns === false,
          },
        }));
      },
    },
    {
      key: 'table-fixed-column-widths',
      label: t(
        locked ? 'event:FixedColumnWidths' : 'event:ResponsiveColumnWidths',
      ),
      icon: LockSvg,
      checked: locked,
      disabled: available <= 0,
      onPress: () => {
        updateData(current => {
          const colWidths = getWidths(current);
          const nextLocked = current.sourceNode.lockedColumnWidths !== true;
          const width = nextLocked
            ? current.width
            : `${Math.min(100, ((sum(colWidths) + TABLE_OUTER_BORDER_WIDTH) / available) * 100)}%`;
          return {
            ...current,
            width,
            sourceNode: {
              ...current.sourceNode,
              colWidths,
              lockedColumnWidths: nextLocked,
              width: width ?? current.sourceNode.width,
            },
          };
        });
      },
    },
    {
      key: 'table-background-color',
      label: 'Cell background color',
      icon: PaintSvg,
      disabled: !presentDrawer,
      onPress: () => {
        const latest = context.getData();
        if (!latest || !presentDrawer) return;
        const initialColor =
          latest.rows
            .flatMap(row => row.cells)
            .find(cell => cell.sourceNode?.backgroundColor)?.sourceNode
            ?.backgroundColor ?? null;
        // Web: cell/menus/background/TableCellBackgroundColorPicker.tsx:28–51.
        // This menu targets the entire table, so all its cells form the selection.
        presentDrawer(props => (
          <TableBackgroundDrawer
            {...props}
            initialColor={initialColor}
            update={backgroundColor =>
              updateData(current =>
                withTableRows(
                  current,
                  current.rows.map(row => ({
                    ...row,
                    cells: row.cells.map(cell => ({
                      ...cell,
                      sourceNode: { ...cell.sourceNode, backgroundColor },
                    })),
                  })),
                ),
              )
            }
          />
        ));
      },
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}
