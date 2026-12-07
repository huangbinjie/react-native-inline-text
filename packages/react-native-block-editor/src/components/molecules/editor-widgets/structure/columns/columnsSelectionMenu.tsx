/**
 * Columns widget selection actions.
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Native actions for the layout-container menu, aligned with the
 *              web layout toolbar while keeping mutations in the widget data.
 */
import React from 'react';

import EditSvg from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import LinkSvg from "../../../../../assets/svgs/icons/file/link_line.svg";
import LockSvg from "../../../../../assets/svgs/icons/system/lock_line.svg";
import {
  type RteBusinessWidgetData,
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";

import { ColumnsEditDrawer } from './ColumnsEditDrawer';

function updateSourceNode(
  context: WidgetMenuContext<RteBusinessWidgetData>,
  patch: Record<string, unknown>,
) {
  context.updateData(current => ({
    ...current,
    sourceNode: { ...current.sourceNode, ...patch },
  }));
}

export function getColumnsSelectionMenu(
  context: WidgetMenuContext<RteBusinessWidgetData>,
): WidgetMenuItem[] {
  const sourceNode = context.getData()?.sourceNode;
  const columnCount = sourceNode?.children?.length ?? 0;
  const linkedColumns = sourceNode?.linkedColumns === true;
  const lockedColumnWidths = sourceNode?.lockedColumnWidths === true;

  // Web: apps/web-common/components-ui/lexical/plugin/layout/float/LayoutToolbar.tsx:30-37
  // and its edit/link/lock/copy controls. Add line and delete come from the
  // shared block menu, matching the web insertion menu's document-level action.
  return [
    {
      key: 'edit-columns',
      icon: EditSvg,
      label: context.t('event:EditColumns'),
      onPress: () => {
        if (!context.presentDrawer) return;
        const currentNode = context.getData()?.sourceNode;
        if (!currentNode) return;
        context.presentDrawer(drawerProps => (
          <ColumnsEditDrawer
            {...drawerProps}
            session={{
              update: (templateColumns, nextCount) => {
                const currentChildren =
                  context.getData()?.sourceNode.children ?? [];
                const children = Array.from(
                  { length: nextCount },
                  (_, index) =>
                    currentChildren[index] ?? {
                      children: [],
                      html: '',
                      type: 'layout-item',
                    },
                );
                context.updateData(current => ({
                  ...current,
                  sourceNode: {
                    ...current.sourceNode,
                    children,
                    templateColumns,
                  },
                }));
              },
            }}
          />
        ));
      },
    },
    {
      key: 'linked-columns',
      icon: LinkSvg,
      label: context.t(
        linkedColumns
          ? 'event:LinkedColumnWidths'
          : 'event:IndependentColumnWidths',
      ),
      checked: linkedColumns,
      disabled: columnCount < 2,
      onPress: () =>
        updateSourceNode(context, { linkedColumns: !linkedColumns }),
    },
    {
      key: 'locked-column-widths',
      icon: LockSvg,
      label: context.t(
        lockedColumnWidths
          ? 'event:FixedColumnWidths'
          : 'event:ResponsiveColumnWidths',
      ),
      checked: lockedColumnWidths,
      disabled: columnCount < 2,
      onPress: () =>
        updateSourceNode(context, { lockedColumnWidths: !lockedColumnWidths }),
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}
