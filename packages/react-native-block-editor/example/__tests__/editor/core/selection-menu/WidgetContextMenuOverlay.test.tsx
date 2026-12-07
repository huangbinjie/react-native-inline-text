/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import type { ViewInstance } from 'react-native';
import type { ScrollablePopoverRef } from '@rte-test/hooks/useScrollPopoverIntoView';
import { Portal } from 'react-native-paper';

import { WidgetContextMenuOverlay } from '@rte-test/core/selection-menu/WidgetContextMenuOverlay';

import { fireEvent, render, waitFor } from '@test-harness/rteRender';

const items = [
  {
    key: 'size',
    label: 'Size',
    children: [
      { key: 'small', label: 'Small', onPress: jest.fn() },
      { key: 'full', label: 'Full', onPress: jest.fn() },
    ],
  },
];

it('scrolls before showing the menu and never scrolls again when children open', async () => {
  const scrollTo = jest.fn();
  const measureInWindow = jest.fn(callback => callback(0, 100, 390, 600));
  const blockRef = {
    measureInWindow: jest.fn(callback => callback(16, 250, 358, 200)),
  } as unknown as ViewInstance;
  const view = render(
    <Portal.Host>
      <WidgetContextMenuOverlay
        anchor={{ x: 16, y: 650, width: 358, height: 200 }}
        blockRef={blockRef}
        scrollRef={{
          current: { scrollTo, measureInWindow } as ScrollablePopoverRef,
        }}
        scrollOffsetRef={{ current: 100 }}
        items={items}
        onClosed={jest.fn()}
        onActionError={jest.fn()}
      />
    </Portal.Host>,
  );
  expect(view.queryByLabelText('Size')).toBeNull();
  await waitFor(() => expect(view.getByLabelText('Size')).toBeTruthy());
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo.mock.calls[0][0].animated).toBe(false);
  fireEvent.press(view.getByLabelText('Size'));
  expect(view.getByLabelText('Small')).toBeTruthy();
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(blockRef.measureInWindow).toHaveBeenCalledTimes(1);
});

it('opens without scrolling when the block and expanded menu already fit', async () => {
  const scrollTo = jest.fn();
  const measureInWindow = jest.fn(callback => callback(0, 0, 390, 844));
  const view = render(
    <Portal.Host>
      <WidgetContextMenuOverlay
        anchor={{ x: 16, y: 100, width: 358, height: 150 }}
        scrollRef={{
          current: { scrollTo, measureInWindow } as ScrollablePopoverRef,
        }}
        scrollOffsetRef={{ current: 0 }}
        items={items}
        onClosed={jest.fn()}
        onActionError={jest.fn()}
      />
    </Portal.Host>,
  );
  await waitFor(() => expect(view.getByLabelText('Size')).toBeTruthy());
  expect(scrollTo).not.toHaveBeenCalled();
});
