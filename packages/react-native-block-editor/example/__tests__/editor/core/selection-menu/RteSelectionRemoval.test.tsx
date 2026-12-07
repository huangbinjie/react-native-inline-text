/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { Text } from 'react-native';
import type { WidgetMenuContext } from 'react-native-block-editor/editor/core/selection-menu/types';

import {
  RteSelectionFrame,
  RteSelectionProvider,
  useRteSelectionRemoval,
} from '@rte-test/core/selection-menu/RteSelectionFrame';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('@rte-test/core/SortableBlockList', () => ({
  useSortableDrag: () => null,
}));
jest.mock('@rte-test/core/selection-menu/WidgetContextMenuOverlay', () => ({
  WidgetContextMenuOverlay: () => null,
}));

const touch = { nativeEvent: { pageX: 10, pageY: 10 } };
const noMenu = () => [];

function setup({ cursor = false, canRemove = true } = {}) {
  const removeParent = jest.fn(() => true);
  const removeChild = jest.fn(() => true);
  const context: WidgetMenuContext = {
    blockId: 'parent',
    canRemove,
    t: ((key: string) => key) as never,
    getData: () => ({}),
    updateData: () => true,
    remove: removeParent,
    closeMenu: () => {},
  };
  let removal: ReturnType<typeof useRteSelectionRemoval>;
  function Probe() {
    const current = useRteSelectionRemoval();
    React.useLayoutEffect(() => {
      removal = current;
    }, [current]);
    return null;
  }
  const scene = (focusedBlockId: string | null, mounted = true) => (
    <RteSelectionProvider
      focusedBlockId={focusedBlockId}
      cursorBlockId={cursor ? 'parent' : null}
    >
      {mounted ? (
        <RteSelectionFrame
          selectionKey="parent"
          ownerId="parent"
          context={context}
          menu={noMenu}
        >
          <RteSelectionFrame
            selectionKey="child"
            ownerId="parent"
            context={{ ...context, blockId: 'child', remove: removeChild }}
            menu={noMenu}
          >
            <Text>Child</Text>
          </RteSelectionFrame>
        </RteSelectionFrame>
      ) : null}
      <Probe />
    </RteSelectionProvider>
  );
  const view = render(scene(cursor ? null : 'parent'));
  return {
    ...view,
    scene,
    getRemoval: () => removal,
    removeParent,
    removeChild,
  };
}

it('deletes the selected child instead of its parent without requiring a menu or input', () => {
  const view = setup();
  const child = view.getByText('Child').parent!;
  fireEvent(child, 'touchStartCapture', touch);
  fireEvent(child, 'touchEndCapture', touch);
  expect(view.getRemoval()?.canRemove).toBe(true);
  const selectedRemoval = view.getRemoval();
  view.rerender(view.scene('parent'));
  expect(view.getRemoval()).toBe(selectedRemoval);
  act(() => view.getRemoval()!.remove());
  expect(view.removeChild).toHaveBeenCalledTimes(1);
  expect(view.removeParent).not.toHaveBeenCalled();

  view.rerender(view.scene('text'));
  expect(view.getRemoval()).toBeUndefined();
});

it('provides the cursor block action and clears it when its target unmounts', () => {
  const view = setup({ cursor: true });
  act(() => view.getRemoval()!.remove());
  expect(view.removeParent).toHaveBeenCalledTimes(1);
  expect(view.removeChild).not.toHaveBeenCalled();
  view.rerender(view.scene(null, false));
  expect(view.getRemoval()).toBeUndefined();
});

it('publishes the selected target deletion restriction', () => {
  const view = setup({ canRemove: false });
  expect(view.getRemoval()?.canRemove).toBe(false);
});
