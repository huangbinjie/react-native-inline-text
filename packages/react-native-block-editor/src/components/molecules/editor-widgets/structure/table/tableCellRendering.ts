/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Cell appearance and independent borders, preserving wire node data.
 * Web: apps/web-common/components-ui/lexical/nodes/table/TableCellServerView.tsx:53-114.
 */
import type { ViewStyle } from 'react-native';

import type { RichTextNode } from "../../../editor/types";
import {
  isRecord,
  parseLength,
} from "../../../editor/utils/common";
import { colors } from "../../../../../themes/appTheme";

export const TABLE_BORDER_SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Side = (typeof TABLE_BORDER_SIDES)[number];
export interface TableBorder {
  color: string;
  width: number;
  style: string;
}

function resolveBorder(value: unknown): TableBorder {
  const border = isRecord(value) ? value : {};
  const style = typeof border.style === 'string' ? border.style : 'solid';
  const width =
    typeof border.width === 'number'
      ? border.width
      : (parseLength(
          typeof border.width === 'string' ? border.width : undefined,
        ) ?? 1);
  return {
    color: typeof border.color === 'string' ? border.color : colors.shades[300],
    style,
    width: style === 'none' || style === 'hidden' ? 0 : width,
  };
}

export function getTableCellAppearance(node: RichTextNode) {
  const border = isRecord(node.border) ? node.border : undefined;
  const uniform =
    border && 'color' in border && 'width' in border && 'style' in border;
  const borders = {} as Record<Side, TableBorder>;
  TABLE_BORDER_SIDES.forEach(side => {
    const resolved = resolveBorder(uniform ? border : border?.[side]);
    const hidden =
      node.hideBorder === true ||
      (isRecord(node.hideBorder) && node.hideBorder[side] === true);
    borders[side] = {
      ...resolved,
      color: hidden ? (node.backgroundColor ?? 'transparent') : resolved.color,
    };
  });
  let justifyContent: ViewStyle['justifyContent'] = 'flex-start';
  if (node.verticalAlign === 'middle') justifyContent = 'center';
  if (node.verticalAlign === 'bottom') justifyContent = 'flex-end';
  // Body cells stay transparent so an explicit table background is visible.
  const backgroundColor =
    node.backgroundColor ||
    ((node.headerState ?? 0) > 0 ? colors.shades[400] : 'transparent');
  return { backgroundColor, borders, justifyContent };
}
