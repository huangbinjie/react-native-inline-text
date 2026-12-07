/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { Pressable, Text } from 'react-native';
import { useWidgetRegistry } from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import type { WidgetInsertOption } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { EditorInsertBlockDrawer } from 'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer';

import { StackDrawer } from '@package-test/components/molecules/app-drawer/stack/StackDrawer';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock(
  'react-native-block-editor/editor/core/context/EditorBlockRegistryContext',
  () => ({
    useWidgetRegistry: jest.fn(),
  }),
);
jest.mock(
  '@package-test/components/molecules/app-drawer/stack/StackDrawer',
  () => ({
    StackDrawer: ({
      visible,
      children,
    }: React.PropsWithChildren<{ visible: boolean }>) =>
      visible ? children : null,
  }),
);
jest.mock(
  '@package-test/components/molecules/app-drawer/stack/StackScreenContainer',
  () => ({
    StackScreenContainer: ({
      children,
      header,
    }: React.PropsWithChildren<{ header?: React.ReactNode }>) => (
      <>
        {header}
        {children}
      </>
    ),
  }),
);
jest.mock('@react-navigation/stack', () => ({
  createStackNavigator: () => ({
    Navigator: ({ children }: React.PropsWithChildren) => children,
    Screen: ({ children }: { children: (props: unknown) => React.ReactNode }) =>
      children({ navigation: { push: jest.fn() }, route: {} }),
  }),
}));

const configuredNode = { type: 'custom-node', customValue: 'configured' };

function setup(insertOptions?: WidgetInsertOption[]) {
  const renderConfiguration = jest.fn(({ visible, onClose, onSubmit }) =>
    visible ? (
      <>
        <Text>Configuration</Text>
        <Pressable
          accessibilityLabel="Confirm"
          onPress={() => onSubmit(configuredNode)}
        />
        <Pressable accessibilityLabel="Cancel" onPress={onClose} />
      </>
    ) : null,
  );
  const options: WidgetInsertOption[] = [
    {
      key: 'custom',
      widgetKey: 'custom',
      label: 'Custom',
      description: 'Configure before insertion',
      icon: () => null,
      renderInsertDrawer: renderConfiguration,
    },
    {
      key: 'immediate',
      widgetKey: 'immediate',
      label: 'Immediate',
      description: 'Insert directly',
      icon: () => null,
      sourceNode: { type: 'immediate' },
    },
  ];
  jest.mocked(useWidgetRegistry).mockReturnValue({
    getInsertOptions: () => insertOptions ?? options,
  } as never);
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const onClosed = jest.fn();
  const view = render(
    <EditorInsertBlockDrawer
      visible
      onSelect={onSelect}
      onClose={onClose}
      onClosed={onClosed}
    />,
  );
  return {
    ...view,
    onSelect,
    onClose,
    onClosed,
    renderConfiguration,
    finishMenuClose: () =>
      act(() => view.UNSAFE_getByType(StackDrawer).props.onClosed()),
    setVisible: (visible: boolean) =>
      view.rerender(
        <EditorInsertBlockDrawer
          visible={visible}
          onSelect={onSelect}
          onClose={onClose}
          onClosed={onClosed}
        />,
      ),
  };
}

it('shows Event, CTA Elements and Tools in order and switches the visible insert options', () => {
  const entries = [
    { key: 'promo', group: 'tools', label: 'Promo banner' },
    { key: 'product', group: 'cta', label: 'Product banner' },
    { key: 'event-info', group: 'event', label: 'Event info' },
    { key: 'divider', label: 'Divider' },
  ];
  const view = setup(
    entries.map(entry => ({
      ...entry,
      widgetKey: entry.key,
      description: '',
      icon: () => null,
      sourceNode: { type: entry.key },
    })),
  );
  expect(view.getAllByRole('tab')).toEqual(
    ['Event', 'CTA Elements', 'Tools'].map(name =>
      view.getByRole('tab', { name }),
    ),
  );
  expect(view.getByRole('button', { name: 'Event info' })).toBeOnTheScreen();
  fireEvent.press(view.getByRole('tab', { name: 'CTA Elements' }));
  expect(view.queryByRole('button', { name: 'Event info' })).toBeNull();
  expect(
    view.getByRole('button', { name: 'Product banner' }),
  ).toBeOnTheScreen();
  fireEvent.press(view.getByRole('tab', { name: 'Tools' }));
  expect(view.queryByRole('button', { name: 'Product banner' })).toBeNull();
  expect(view.getByRole('button', { name: 'Promo banner' })).toBeOnTheScreen();
  expect(view.getByRole('button', { name: 'Divider' })).toBeOnTheScreen();
});

it('notifies the editor only after the insert menu finishes closing', () => {
  const view = setup();
  act(() => view.UNSAFE_getByType(StackDrawer).props.onClose());
  expect(view.onClose).toHaveBeenCalledTimes(1);
  expect(view.onClosed).not.toHaveBeenCalled();
  view.setVisible(false);
  view.finishMenuClose();
  expect(view.onClosed).toHaveBeenCalledTimes(1);
});

it('closes the menu before mounting configuration, then inserts the confirmed node once', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Custom'));
  expect(view.UNSAFE_getByType(StackDrawer).props.visible).toBe(false);
  expect(view.renderConfiguration).not.toHaveBeenCalled();
  expect(view.onClose).not.toHaveBeenCalled();
  view.finishMenuClose();
  expect(view.getByText('Configuration')).toBeTruthy();
  expect(view.onClosed).not.toHaveBeenCalled();
  expect(view.onSelect).not.toHaveBeenCalled();
  const { onSubmit } = view.renderConfiguration.mock.calls.at(-1)![0];
  act(() => {
    onSubmit(configuredNode);
    onSubmit(configuredNode);
  });
  expect(view.onSelect).toHaveBeenCalledTimes(1);
  expect(view.onSelect).toHaveBeenCalledWith('custom', configuredNode);
  expect(view.onClose).toHaveBeenCalledTimes(1);
});

it('forwards a configured batch in order as one insertion', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Custom'));
  view.finishMenuClose();
  const { onSubmit } = view.renderConfiguration.mock.calls.at(-1)![0];
  const secondNode = { type: 'custom-node', customValue: 'second' };
  act(() => onSubmit(configuredNode, secondNode));
  expect(view.onSelect).toHaveBeenCalledTimes(1);
  expect(view.onSelect).toHaveBeenCalledWith(
    'custom',
    configuredNode,
    secondNode,
  );
});

it('cancels without inserting and rejects callbacks from a previous configuration', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Custom'));
  view.finishMenuClose();
  const previous = view.renderConfiguration.mock.calls.at(-1)![0];
  fireEvent.press(view.getByLabelText('Cancel'));
  expect(view.onClose).toHaveBeenCalledTimes(1);
  expect(view.onSelect).not.toHaveBeenCalled();
  expect(view.queryByText('Custom')).toBeNull();
  view.setVisible(false);
  view.setVisible(true);
  fireEvent.press(view.getByLabelText('Custom'));
  view.finishMenuClose();
  act(() => previous.onSubmit(configuredNode));
  expect(view.onSelect).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText('Confirm'));
  expect(view.onSelect).toHaveBeenCalledTimes(1);
});

it('continues to insert options without configuration immediately', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Immediate'));
  expect(view.onSelect).toHaveBeenCalledWith('immediate', {
    type: 'immediate',
  });
  expect(view.onClose).toHaveBeenCalledTimes(1);
});

it('rejects pending confirmation after the host closes and reopens', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Custom'));
  view.finishMenuClose();
  const pending = view.renderConfiguration.mock.calls.at(-1)![0];
  view.rerender(
    <EditorInsertBlockDrawer
      visible={false}
      onSelect={view.onSelect}
      onClose={view.onClose}
    />,
  );
  view.rerender(
    <EditorInsertBlockDrawer
      visible
      onSelect={view.onSelect}
      onClose={view.onClose}
    />,
  );
  act(() => pending.onSubmit(configuredNode));
  expect(view.onSelect).not.toHaveBeenCalled();
  expect(view.queryByText('Configuration')).toBeNull();
});

it('does not launch configuration if the host closes while the menu is animating out', () => {
  const view = setup();
  fireEvent.press(view.getByLabelText('Custom'));
  const completeClose = view.UNSAFE_getByType(StackDrawer).props.onClosed;
  view.setVisible(false);
  act(() => completeClose());
  expect(view.renderConfiguration).not.toHaveBeenCalled();
  view.setVisible(true);
  act(() => completeClose());
  expect(view.getByLabelText('Custom')).toBeTruthy();
  expect(view.renderConfiguration).not.toHaveBeenCalled();
  expect(view.onSelect).not.toHaveBeenCalled();
});

it('ignores repeated menu taps and repeated close notifications', () => {
  const view = setup();
  const option = view.getByLabelText('Custom');
  act(() => {
    fireEvent.press(option);
    fireEvent.press(option);
  });
  view.finishMenuClose();
  view.finishMenuClose();
  fireEvent.press(view.getByLabelText('Confirm'));
  expect(view.onSelect).toHaveBeenCalledTimes(1);
  expect(view.onClose).toHaveBeenCalledTimes(1);
});
