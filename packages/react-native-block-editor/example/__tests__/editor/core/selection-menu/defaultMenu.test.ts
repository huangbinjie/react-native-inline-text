/**
 * Public menu helper accepts business node contexts and honors deletion policy.
 * @author Bin Huang
 * @date 2026-10-08
 */
import type { TFunction } from 'i18next';
import { getDefaultSelectionMenu } from 'react-native-block-editor/editor/core/selection-menu/defaultMenu';
import type { WidgetMenuContext } from 'react-native-block-editor/editor/core/selection-menu/types';

it('lets business menus reuse Delete without internal data accessors', () => {
  const remove = jest.fn(() => true);
  const context: WidgetMenuContext = {
    blockId: 'event-description',
    canRemove: true,
    t: ((key: string) => key) as TFunction,
    getData: () => ({ sourceNode: { type: 'post-event-description' } }),
    updateData: () => true,
    remove,
    closeMenu: jest.fn(),
  };
  const menu = getDefaultSelectionMenu(context);
  expect(menu[0].destructive).toBe(true);
  expect(menu[0].icon).toBeDefined();
  menu[0].onPress?.();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(getDefaultSelectionMenu({ ...context, canRemove: false })).toEqual([]);
});

it('offers paragraph insertion independently of deletion permission', () => {
  const above = jest.fn();
  const below = jest.fn();
  const items = getDefaultSelectionMenu({
    canRemove: false,
    remove: () => false,
    t: ((key: string) => key) as TFunction,
    insertLineAbove: above,
    insertLineBelow: below,
  });
  expect(items.map(item => item.key)).toEqual(['add-line']);
  const lines = items[0].children!;
  expect(lines.map(item => item.key)).toEqual([
    'add-line-above',
    'add-line-below',
  ]);
  expect(lines.every(item => item.icon)).toBe(true);
  lines[0].onPress?.();
  lines[1].onPress?.();
  expect(above).toHaveBeenCalledTimes(1);
  expect(below).toHaveBeenCalledTimes(1);
});

it('separates built-in actions from preceding custom menu items', () => {
  const items = getDefaultSelectionMenu(
    {
      canRemove: true,
      remove: jest.fn(),
      t: ((key: string) => key) as TFunction,
      insertLineAbove: jest.fn(),
      insertLineBelow: jest.fn(),
    },
    { separatorBefore: true },
  );

  expect(items.map(item => item.separatorBefore)).toEqual([true, true]);
});
