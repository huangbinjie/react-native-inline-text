/**
 * Screen-space geometry and submenu stability regressions.
 * @author Bin Huang
 * @date 2026-10-08
 */
import type { WidgetMenuItem } from 'react-native-block-editor/editor/core/selection-menu/types';

import { contextMenuLayout } from '@rte-test/core/selection-menu/contextMenuLayout';

const items: WidgetMenuItem[] = [
  { key: 'edit', label: 'Edit', onPress: () => {} },
  {
    key: 'size',
    label: 'Size',
    children: [
      { key: 'small', label: 'Small (50%)', onPress: () => {} },
      { key: 'full', label: 'Fill container (100%)', onPress: () => {} },
    ],
  },
  { key: 'delete', label: 'Delete', onPress: () => {} },
];
const viewport = { width: 390, height: 844, top: 54, bottom: 34 };

describe('context menu placement', () => {
  it('reserves the overlay submenu before opening and keeps the menu width fixed', () => {
    const layout = contextMenuLayout(
      { x: 16, y: 500, width: 358, height: 200 },
      viewport,
      items,
    );
    expect(layout.width).toBe(280);
    expect(layout.menuY + layout.reservedHeight).toBeLessThanOrEqual(
      844 - 34 - 16,
    );
    expect(layout.menuY).toBeLessThan(700);
    // Expanded state is intentionally not an input: opening Size only changes
    // visibility inside this pre-reserved frame, never its screen-space anchor.
  });

  it('keeps a tall block unchanged and places its menu within the viewport', () => {
    const layout = contextMenuLayout(
      { x: 16, y: -200, width: 358, height: 1400 },
      viewport,
      items,
    );
    expect(layout.menuY).toBeGreaterThanOrEqual(54 + 16);
    expect(layout.menuY + layout.reservedHeight).toBeLessThanOrEqual(
      844 - 34 - 16,
    );
  });
  it('caps the available panel height for menus larger than the viewport', () => {
    const large = Array.from({ length: 30 }, (_, index) => ({
      key: String(index),
      label: String(index),
      onPress: () => {},
    }));
    const layout = contextMenuLayout(
      { x: 0, y: 700, width: 358, height: 100 },
      viewport,
      large,
    );
    expect(layout.menuY).toBe(70);
    expect(layout.availableHeight).toBe(724);
    expect(layout.reservedHeight).toBeGreaterThan(layout.availableHeight);
  });
});
