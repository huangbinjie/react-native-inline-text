/**
 * Frozen screen-space placement reserves submenu space before presentation.
 * @author Bin Huang
 * @date 2026-10-08
 */
import { clamp } from 'es-toolkit';

import { sizes } from "../../../../../themes/appTheme";

import type { WidgetMenuItem } from './types';

export interface MenuAnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface MenuViewport {
  width: number;
  height: number;
  top: number;
  bottom: number;
}
export const MENU_ROW_HEIGHT = 52;
const PANEL_PADDING = sizes.xs * 2;
const GAP = 12;
const EDGE = 16;
export const MENU_WIDTH = 280;

function largestSubmenu(items: readonly WidgetMenuItem[]): number {
  return items.reduce(
    (height, item) =>
      item.children
        ? Math.max(
            height,
            (item.children.length + 1) * MENU_ROW_HEIGHT + PANEL_PADDING,
            largestSubmenu(item.children),
          )
        : height,
    0,
  );
}

export function contextMenuLayout(
  anchor: MenuAnchorRect,
  viewport: MenuViewport,
  items: readonly WidgetMenuItem[],
) {
  const width = Math.max(1, Math.min(MENU_WIDTH, viewport.width - EDGE * 2));
  const rootHeight = items.length * MENU_ROW_HEIGHT + PANEL_PADDING;
  const reservedHeight = items.reduce(
    (height, item, index) =>
      item.children
        ? Math.max(
            height,
            PANEL_PADDING / 2 +
              index * MENU_ROW_HEIGHT +
              largestSubmenu([item]),
          )
        : height,
    rootHeight,
  );
  const top = viewport.top + EDGE;
  const bottom = viewport.height - viewport.bottom - EDGE;
  const availableHeight = Math.max(1, bottom - top);
  const height = Math.min(reservedHeight, availableHeight);
  const menuY = clamp(
    anchor.y + anchor.height + GAP,
    top,
    Math.max(top, bottom - height),
  );
  return {
    width,
    menuX: clamp(
      anchor.x + anchor.width / 2 - width / 2,
      EDGE,
      Math.max(EDGE, viewport.width - EDGE - width),
    ),
    menuY,
    availableHeight: Math.max(1, bottom - menuY),
    reservedHeight,
  };
}
