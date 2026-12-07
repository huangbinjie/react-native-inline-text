/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的菜单项判定纯函数（是否含图标 / 是否为可点击 action 项 /
 *              选中项行号）与列表 key 解算，从 DropdownMenu.tsx 拆出，行为不变。
 */
import type { DropdownMenuActionItem, DropdownMenuItem } from './types';

export function hasAnyIcon(items: (DropdownMenuItem | null)[]): boolean {
  return items.some(item => isActionItem(item) && item.icon != null);
}

export function isActionItem(
  item: DropdownMenuItem | null,
): item is DropdownMenuActionItem {
  return (
    item !== null &&
    item.kind !== 'header' &&
    item.kind !== 'footer' &&
    item.kind !== 'divider'
  );
}

/**
 * 展开时滚动定位的目标行号（无选中项返回 -1）。
 *
 * 事实源优先：item 显式标记 `selected: true`（调用方业务态的直接表达）。
 * 未显式标记时回退历史约定——选中态用 `CheckLineIcon` 表达，故「首个带 icon 的 action 项」
 * 即选中项（SettingsDrawer / EventStatusSelect 等消费方沿用该约定）。
 */
export function findSelectedItemIndex(
  items: (DropdownMenuItem | null)[] | undefined,
): number {
  if (!items) {
    return -1;
  }

  const explicitIndex = items.findIndex(
    item => isActionItem(item) && item.selected === true,
  );

  if (explicitIndex >= 0) {
    return explicitIndex;
  }

  return items.findIndex(item => isActionItem(item) && item.icon != null);
}

/**
 * 行 key：divider/null 没有 id，按行号区分；其余优先 item.id（列表静态，index 稳定）。
 */
export function getMenuItemKey(
  item: DropdownMenuItem | null,
  index: number,
): string | number {
  if (item === null || item.kind === 'divider') {
    return `divider-${index}`;
  }

  return item.id ?? index;
}
