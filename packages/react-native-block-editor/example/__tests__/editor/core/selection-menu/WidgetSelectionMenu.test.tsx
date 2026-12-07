/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';

import { WidgetSelectionMenu } from '@rte-test/core/selection-menu/WidgetSelectionMenu';

import { fireEvent, render, waitFor } from '@test-harness/rteRender';

describe('WidgetSelectionMenu', () => {
  it('renders nested items without a back row and closes before executing a leaf', () => {
    const calls: string[] = [];
    const items = [
      {
        key: 'size',
        label: 'Size',
        children: [
          {
            key: 'advanced',
            label: 'More',
            children: [
              {
                key: 'small',
                label: 'Small (50%)',
                checked: true,
                onPress: () => {
                  calls.push('small');
                },
              },
            ],
          },
        ],
      },
    ];
    const view = render(
      <WidgetSelectionMenu
        items={items}
        onClose={() => {
          calls.push('close');
        }}
        onActionError={jest.fn()}
      />,
    );
    expect(view.queryByLabelText('Small (50%)')).toBeNull();
    fireEvent.press(view.getByLabelText('Size'));
    fireEvent.press(view.getByLabelText('More'));
    expect(
      view.getByLabelText('Small (50%)').props.accessibilityState.selected,
    ).toBe(true);
    expect(view.queryByLabelText('Back')).toBeNull();
    fireEvent.press(view.getByLabelText('More'));
    expect(view.queryByLabelText('Small (50%)')).toBeNull();
    fireEvent.press(view.getByLabelText('More'));
    fireEvent.press(view.getByLabelText('Small (50%)'));
    expect(calls).toEqual(['close', 'small']);
  });

  it('does not execute disabled items and routes rejected async actions', async () => {
    const disabled = jest.fn();
    const error = new Error('drawer failed');
    const onActionError = jest.fn();
    const onClose = jest.fn();
    const view = render(
      <WidgetSelectionMenu
        items={[
          {
            key: 'disabled',
            label: 'Disabled',
            disabled: true,
            onPress: disabled,
          },
          {
            key: 'select-event',
            label: 'Select event',
            onPress: () => Promise.reject(error),
          },
        ]}
        onClose={onClose}
        onActionError={onActionError}
      />,
    );
    fireEvent.press(view.getByLabelText('Disabled'));
    expect(disabled).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(view.getByLabelText('Select event'));
    await waitFor(() => expect(onActionError).toHaveBeenCalledWith(error));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
