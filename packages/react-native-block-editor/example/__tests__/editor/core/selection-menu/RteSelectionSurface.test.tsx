/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  RteHostProvider,
  useRteHost,
} from 'react-native-block-editor/editor/core/context/RteHostContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import type { WidgetMenuContext } from 'react-native-block-editor/editor/core/selection-menu/types';

import {
  RteSelectionFrame,
  RteSelectionProvider,
} from '@rte-test/core/selection-menu/RteSelectionFrame';
import { RteSelectionSurface } from '@rte-test/core/selection-menu/RteSelectionSurface';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@rte-test/core/SortableBlockList', () => ({
  useSortableDrag: () => null,
}));
jest.mock('@rte-test/core/selection-menu/WidgetContextMenuOverlay', () => ({
  WidgetContextMenuOverlay: () => null,
}));

const context: WidgetMenuContext = {
  blockId: 'group',
  canRemove: true,
  t: ((key: string) => key) as never,
  getData: () => ({}),
  updateData: () => true,
  remove: () => true,
  closeMenu: () => {},
};
const menu = () => [];
const touch = { nativeEvent: { pageX: 10, pageY: 10 } };

function WidthProbe() {
  return <Text>{`Content width: ${useRteHost().contentWidth}`}</Text>;
}

it('tracks a reordered child and explicitly selects its parent without narrowing document content', () => {
  const selectParent = jest.fn();
  const host = { contentWidth: 320, widgetRegistry: new WidgetRegistry() };
  const screen = (before: boolean) => (
    <RteHostProvider value={host}>
      <RteSelectionProvider focusedBlockId="group">
        <RteSelectionSurface>
          {before ? <Text>Preceding content</Text> : null}
          <RteSelectionFrame
            selectionKey="group"
            ownerId="group"
            context={context}
            menu={menu}
            onSelect={selectParent}
          >
            <RteSelectionFrame
              selectionKey="ticket"
              ownerId="group"
              context={context}
              menu={menu}
            >
              <Text>Ticket</Text>
            </RteSelectionFrame>
          </RteSelectionFrame>
          <WidthProbe />
        </RteSelectionSurface>
      </RteSelectionProvider>
    </RteHostProvider>
  );
  const view = render(screen(true));
  const measurements: ((
    x: number,
    y: number,
    width: number,
    height: number,
  ) => void)[] = [];
  const measureLayout = jest.fn(
    (_surface: unknown, callback: (typeof measurements)[number]) => {
      measurements.push(callback);
    },
  );
  for (const node of view.UNSAFE_getAllByType(View)) {
    if (node.instance?.measureLayout)
      node.instance.measureLayout = measureLayout;
  }
  expect(view.queryByLabelText('SelectParentBlock')).toBeNull();
  const ticket = view.getByText('Ticket').parent!;
  fireEvent(ticket, 'touchStartCapture', touch);
  fireEvent(ticket, 'touchEndCapture', touch);
  act(() => measurements.shift()!(0, 120, 320, 28));
  expect(
    StyleSheet.flatten(view.getByLabelText('SelectParentBlock').props.style)
      .top,
  ).toBe(120);
  expect(view.getByText('Content width: 320')).toBeTruthy();

  const previousMeasures = measureLayout.mock.calls.length;
  view.rerender(screen(false));
  expect(measureLayout.mock.calls.length).toBeGreaterThan(previousMeasures);
  act(() => measurements.shift()!(0, 20, 320, 28));
  expect(
    StyleSheet.flatten(view.getByLabelText('SelectParentBlock').props.style)
      .top,
  ).toBe(20);
  expect(view.getByText('Ticket').parent).toBe(ticket);
  expect(view.getByText('Content width: 320')).toBeTruthy();

  fireEvent.press(view.getByLabelText('SelectParentBlock'));
  expect(selectParent).toHaveBeenCalledWith(true);
  expect(view.queryByLabelText('SelectParentBlock')).toBeNull();
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
});
