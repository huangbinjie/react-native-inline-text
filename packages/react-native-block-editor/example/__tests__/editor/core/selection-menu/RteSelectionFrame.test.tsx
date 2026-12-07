import React from 'react';
import { Text, View } from 'react-native';
import { RtePortalHost } from 'react-native-block-editor';
import { RteWidgetProvider } from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import {
  WIDGET_CONTROL,
  type WidgetMenuContext,
} from 'react-native-block-editor/editor/core/selection-menu/types';

import {
  RteSelectionFrame,
  RteSelectionProvider,
  useRteParentSelection,
  useRteSelectTarget,
  useRteSelectionMenu,
  useRteSelectionTarget,
} from '@rte-test/core/selection-menu/RteSelectionFrame';
import { WidgetContextMenuOverlay } from '@rte-test/core/selection-menu/WidgetContextMenuOverlay';
import { act, fireEvent, render } from '@testing-library/react-native';

import 'react-native-block-editor';

jest.mock('@rte-test/core/selection-menu/WidgetContextMenuOverlay', () => ({
  WidgetContextMenuOverlay: () => null,
}));
jest.mock('@rte-test/core/SortableBlockList', () => ({
  ...jest.requireActual('@rte-test/core/SortableBlockList'),
  useSortableDrag: () => ({
    wrapHandle: (children: unknown) => children,
    disabled: false,
  }),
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
const menu = () => [{ key: 'edit', label: 'Edit', onPress: jest.fn() }];
const touch = { nativeEvent: { pageX: 10, pageY: 10 } };

function mockFrameMeasurements(
  view: ReturnType<typeof render>,
  width: number,
  height: number,
) {
  for (const node of view.UNSAFE_getAllByType(View)) {
    if (node.instance?.measureInWindow)
      node.instance.measureInWindow = (measure: (...rect: number[]) => void) =>
        measure(10, 100, width, height);
  }
}

it('builds menu actions only when the frame is selected or targeted', () => {
  const buildMenu = jest.fn(menu);
  const screen = (focusedBlockId: string | null) => (
    <RteSelectionProvider focusedBlockId={focusedBlockId}>
      <RteSelectionFrame
        selectionKey="group"
        ownerId="group"
        context={context}
        menu={buildMenu}
      >
        <Text>Body</Text>
      </RteSelectionFrame>
    </RteSelectionProvider>
  );
  const view = render(screen(null));
  expect(buildMenu).not.toHaveBeenCalled();
  view.rerender(screen('group'));
  expect(buildMenu).toHaveBeenCalled();
  expect(view.getByTestId('rte-selection-border')).toBeTruthy();
  buildMenu.mockClear();
  view.rerender(screen('other'));
  expect(buildMenu).not.toHaveBeenCalled();
});

it('lets a widget menu present a drawer after the menu closes', () => {
  const view = render(
    <RtePortalHost>
      <RteSelectionProvider focusedBlockId="group">
        <RteSelectionFrame
          selectionKey="group"
          ownerId="group"
          selected
          context={context}
          menu={({ presentDrawer }) => [
            {
              key: 'configure',
              label: 'Configure widget',
              onPress: () =>
                presentDrawer?.(
                  ({ visible }) => visible && <Text>Widget configuration</Text>,
                ),
            },
          ]}
        />
        <ToolbarEdit />
      </RteSelectionProvider>
    </RtePortalHost>,
  );
  mockFrameMeasurements(view, 28, 28);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  const { onClosed, items } = view.UNSAFE_getByType(
    WidgetContextMenuOverlay,
  ).props;
  act(() => onClosed());
  expect(view.UNSAFE_queryByType(WidgetContextMenuOverlay)).toBeNull();
  act(() => items[0].onPress());
  expect(view.getByText('Widget configuration')).toBeTruthy();
});

it('keeps unchanged selection subscriptions quiet and delivers real target changes', () => {
  const renders = jest.fn();
  const Target = React.memo(function Target() {
    const selected = useRteSelectionTarget('group', true);
    renders(selected);
    return <Text>{selected ? 'Selected' : 'Unselected'}</Text>;
  });
  const screen = (focusedBlockId: string | null) => (
    <RteSelectionProvider focusedBlockId={focusedBlockId}>
      <Target />
    </RteSelectionProvider>
  );
  const view = render(screen('group'));
  expect(view.getByText('Selected')).toBeTruthy();
  expect(renders).toHaveBeenCalledTimes(1);
  view.rerender(screen('group'));
  expect(renders).toHaveBeenCalledTimes(1);
  view.rerender(screen('other'));
  expect(view.getByText('Unselected')).toBeTruthy();
  expect(renders).toHaveBeenCalledTimes(2);
  view.rerender(screen(null));
  expect(view.getByText('Unselected')).toBeTruthy();
  const withoutProvider = render(<Target />);
  expect(withoutProvider.getByText('Selected')).toBeTruthy();
});

it('keeps action and target-only consumers quiet through menu and parent updates', () => {
  const renders = jest.fn();
  const targetRenders = jest.fn();
  const TicketTarget = React.memo(function TicketTarget() {
    const selected = useRteSelectionTarget('ticket', false);
    targetRenders(selected);
    return <Text>{selected ? 'Ticket selected' : 'Ticket unselected'}</Text>;
  });
  const SelectTicket = React.memo(function SelectTicket() {
    const select = useRteSelectTarget();
    renders(select);
    return (
      <Text onPress={() => select?.('group', 'ticket')}>Select ticket</Text>
    );
  });
  function State() {
    return (
      <Text testID="selection-state">
        {JSON.stringify({
          group: useRteSelectionTarget('group', false),
          ticket: useRteSelectionTarget('ticket', false),
          parent: !!useRteParentSelection(),
          menu: !!useRteSelectionMenu(),
        })}
      </Text>
    );
  }
  const noMenu = () => [];
  const screen = (focusedBlockId: string, showMenu = true) => (
    <RteSelectionProvider focusedBlockId={focusedBlockId}>
      <RteSelectionFrame
        ownerId="group"
        selectionKey="group"
        context={context}
        menu={showMenu ? menu : noMenu}
      >
        <RteSelectionFrame
          ownerId="group"
          selectionKey="ticket"
          context={context}
          menu={showMenu ? menu : noMenu}
        >
          <Text>Ticket body</Text>
        </RteSelectionFrame>
      </RteSelectionFrame>
      <SelectTicket />
      <TicketTarget />
      <State />
    </RteSelectionProvider>
  );
  const view = render(screen('group'));
  const state = () =>
    JSON.parse(view.getByTestId('selection-state').props.children);
  expect(state()).toEqual({
    group: true,
    ticket: false,
    parent: false,
    menu: true,
  });
  expect(renders).toHaveBeenCalledTimes(1);
  expect(targetRenders).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByText('Select ticket'));
  expect(state()).toEqual({
    group: false,
    ticket: true,
    parent: true,
    menu: true,
  });
  expect(view.getByText('Ticket selected')).toBeTruthy();
  expect(targetRenders).toHaveBeenCalledTimes(2);
  view.rerender(screen('group', false));
  expect(state()).toEqual({
    group: false,
    ticket: true,
    parent: true,
    menu: false,
  });
  expect(targetRenders).toHaveBeenCalledTimes(2);
  view.rerender(screen('other', false));
  expect(state()).toEqual({
    group: false,
    ticket: false,
    parent: false,
    menu: false,
  });
  expect(view.getByText('Ticket unselected')).toBeTruthy();
  expect(targetRenders).toHaveBeenCalledTimes(3);
  expect(renders).toHaveBeenCalledTimes(1);
});

it('keeps action subscriptions isolated to the nearest selection provider', () => {
  function Select({ owner }: { owner: string }) {
    const select = useRteSelectTarget();
    return (
      <Text onPress={() => select?.(owner, `${owner}-child`)}>{owner}</Text>
    );
  }
  function State({ owner }: { owner: string }) {
    const selected = useRteSelectionTarget(`${owner}-child`, false);
    return <Text testID={`${owner}-state`}>{String(selected)}</Text>;
  }
  const view = render(
    <RteSelectionProvider focusedBlockId="outer">
      <Select owner="outer" />
      <State owner="outer" />
      <RteSelectionProvider focusedBlockId="inner">
        <Select owner="inner" />
        <State owner="inner" />
      </RteSelectionProvider>
    </RteSelectionProvider>,
  );
  fireEvent.press(view.getByText('inner'));
  expect(view.getByTestId('inner-state').props.children).toBe('true');
  expect(view.getByTestId('outer-state').props.children).toBe('false');
  fireEvent.press(view.getByText('outer'));
  expect(view.getByTestId('outer-state').props.children).toBe('true');
  expect(view.getByTestId('inner-state').props.children).toBe('true');
});

function ToolbarEdit() {
  const edit = useRteSelectionMenu();
  return edit ? (
    <Text accessibilityLabel="Toolbar edit" onPress={edit}>
      Edit
    </Text>
  ) : null;
}

it('selects only the nearest parent and moves Format from the child to that parent', () => {
  const onBlurInput = jest.fn();
  const selectOuter = jest.fn();
  const selectGroup = jest.fn();
  function ParentProbe() {
    const parent = useRteParentSelection();
    const outer = useRteSelectionTarget('outer', false);
    const group = useRteSelectionTarget('group', false);
    const ticket = useRteSelectionTarget('ticket', false);
    return (
      <>
        <Text>{JSON.stringify({ outer, group, ticket })}</Text>
        {parent ? (
          <Text accessibilityLabel="Select parent" onPress={parent.select}>
            Parent
          </Text>
        ) : null}
      </>
    );
  }
  const view = render(
    <RteSelectionProvider focusedBlockId="outer" onBlurInput={onBlurInput}>
      <RteSelectionFrame
        selectionKey="outer"
        ownerId="outer"
        context={context}
        menu={() => [{ key: 'outer', label: 'Outer', onPress: jest.fn() }]}
        onSelect={selectOuter}
      >
        <RteSelectionFrame
          selectionKey="group"
          ownerId="outer"
          context={context}
          menu={() => [{ key: 'group', label: 'Group', onPress: jest.fn() }]}
          onSelect={selectGroup}
        >
          <RteSelectionFrame
            selectionKey="ticket"
            ownerId="outer"
            context={context}
            menu={() => [
              { key: 'ticket', label: 'Ticket', onPress: jest.fn() },
            ]}
          >
            <Text>Nested ticket</Text>
          </RteSelectionFrame>
        </RteSelectionFrame>
      </RteSelectionFrame>
      <ParentProbe />
      <ToolbarEdit />
    </RteSelectionProvider>,
  );
  const frame = view.getByText('Nested ticket').parent!;
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent(frame, 'touchEndCapture', touch);
  expect(
    view.getByText(
      JSON.stringify({ outer: false, group: false, ticket: true }),
    ),
  ).toBeTruthy();
  mockFrameMeasurements(view, 28, 28);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(
    view.UNSAFE_getByType(WidgetContextMenuOverlay).props.items[0].key,
  ).toBe('ticket');
  act(() => view.UNSAFE_getByType(WidgetContextMenuOverlay).props.onClosed());
  onBlurInput.mockClear();

  fireEvent.press(view.getByLabelText('Select parent'));
  expect(selectGroup).toHaveBeenCalledWith(true);
  expect(selectOuter).not.toHaveBeenCalled();
  expect(onBlurInput).not.toHaveBeenCalled();
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
  expect(
    view.getByText(
      JSON.stringify({ outer: false, group: true, ticket: false }),
    ),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(
    view.UNSAFE_getByType(WidgetContextMenuOverlay).props.items[0].key,
  ).toBe('group');
  act(() => view.UNSAFE_getByType(WidgetContextMenuOverlay).props.onClosed());

  fireEvent.press(view.getByLabelText('Select parent'));
  expect(selectOuter).toHaveBeenCalledWith(true);
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
  expect(
    view.getByText(
      JSON.stringify({ outer: true, group: false, ticket: false }),
    ),
  ).toBeTruthy();
  expect(view.queryByLabelText('Select parent')).toBeNull();
});

it('renders no corner controls by default while keeping the selected border and Format menu', () => {
  const view = render(
    <RteSelectionProvider focusedBlockId="group">
      <RteSelectionFrame
        selectionKey="group"
        ownerId="group"
        context={context}
        menu={menu}
      >
        <Text>Widget</Text>
      </RteSelectionFrame>
      <ToolbarEdit />
    </RteSelectionProvider>,
  );
  expect(view.getByTestId('rte-selection-border')).toBeTruthy();
  expect(view.queryByLabelText('Drag block')).toBeNull();
  expect(view.queryByLabelText('Edit block')).toBeNull();
  mockFrameMeasurements(view, 200, 100);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(view.UNSAFE_getByType(WidgetContextMenuOverlay)).toBeTruthy();
});

it('renders and invokes only explicitly declared corner controls', () => {
  const action = jest.fn();
  const Icon = () => null;
  const view = render(
    <RteSelectionFrame
      selectionKey="group"
      ownerId="group"
      selected
      context={context}
      menu={menu}
      controls={{
        topLeft: WIDGET_CONTROL.DRAG,
        bottomLeft: WIDGET_CONTROL.MENU,
        topRight: { icon: Icon, label: 'Share widget', onPress: action },
        bottomRight: { icon: Icon, label: 'Hide widget', onPress: action },
      }}
    >
      <Text>Widget</Text>
    </RteSelectionFrame>,
  );
  expect(view.getByLabelText('Drag block')).toBeTruthy();
  expect(view.getByLabelText('Edit block')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Share widget'));
  fireEvent.press(view.getByLabelText('Hide widget'));
  expect(action).toHaveBeenCalledTimes(2);
});

it('blurs after the frame handles the touch that opens its corner menu', async () => {
  const onBlurInput = jest.fn();
  const onSelect = jest.fn();
  const view = render(
    <RteSelectionProvider focusedBlockId="group" onBlurInput={onBlurInput}>
      <RteSelectionFrame
        selectionKey="group"
        ownerId="group"
        onSelect={onSelect}
        context={context}
        menu={menu}
        controls={{ bottomLeft: WIDGET_CONTROL.MENU }}
      >
        <Text>Widget</Text>
      </RteSelectionFrame>
    </RteSelectionProvider>,
  );
  mockFrameMeasurements(view, 28, 28);
  const edit = view.getByLabelText('Edit block');
  const frame = view.getByText('Widget').parent!;
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent.press(edit);
  fireEvent(frame, 'touchEndCapture', touch);
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onBlurInput).not.toHaveBeenCalled();

  await act(async () => {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  expect(onBlurInput).toHaveBeenCalledTimes(1);
  expect(view.UNSAFE_getByType(WidgetContextMenuOverlay)).toBeTruthy();
});

it('opens a cursor-target menu without selecting the block and keeps it open after blur', () => {
  function Scene() {
    const [cursor, setCursor] = React.useState<string | null>('group');
    return (
      <RteSelectionProvider
        focusedBlockId={null}
        cursorBlockId={cursor}
        onBlurInput={() => setCursor(null)}
      >
        <RteSelectionFrame
          selectionKey="group"
          ownerId="group"
          context={context}
          menu={menu}
        >
          <Text>Cursor target</Text>
        </RteSelectionFrame>
        <ToolbarEdit />
      </RteSelectionProvider>
    );
  }
  const view = render(<Scene />);
  expect(view.queryByTestId('rte-selection-border')).toBeNull();
  mockFrameMeasurements(view, 200, 100);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(view.UNSAFE_getByType(WidgetContextMenuOverlay)).toBeTruthy();
  expect(view.queryByTestId('rte-selection-border')).toBeNull();
  expect(view.queryByLabelText('Toolbar edit')).toBeNull();
});

it('opens the selected child menu from the toolbar and clears the action when text is selected', () => {
  const screen = (focusedBlockId: string, cursorBlockId?: string) => (
    <RteSelectionProvider
      focusedBlockId={focusedBlockId}
      cursorBlockId={cursorBlockId}
    >
      <RteSelectionFrame
        selectionKey="group"
        ownerId="group"
        context={context}
        menu={menu}
      >
        <RteSelectionFrame
          selectionKey="ticket"
          ownerId="group"
          context={context}
          menu={() => [
            {
              key: 'ticket-layout',
              label: 'Ticket layout',
              onPress: jest.fn(),
            },
          ]}
        >
          <Text>Ticket item</Text>
        </RteSelectionFrame>
      </RteSelectionFrame>
      <ToolbarEdit />
    </RteSelectionProvider>
  );
  const view = render(screen('group', 'group'));
  const frame = view.getByText('Ticket item').parent!;
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent(frame, 'touchEndCapture', touch);
  mockFrameMeasurements(view, 28, 28);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(
    view
      .UNSAFE_getByType(WidgetContextMenuOverlay)
      .props.items.map((item: { key: string }) => item.key),
  ).toEqual(['ticket-layout']);
  view.rerender(screen('group', 'group'));
  mockFrameMeasurements(view, 28, 28);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(
    view
      .UNSAFE_getByType(WidgetContextMenuOverlay)
      .props.items.map((item: { key: string }) => item.key),
  ).toEqual(['ticket-layout']);
  view.rerender(screen('text'));
  expect(view.queryByLabelText('Toolbar edit')).toBeNull();
  expect(view.UNSAFE_queryByType(WidgetContextMenuOverlay)).toBeNull();
});

it('selects the nested target exclusively and opens its menu from the toolbar without an edit corner', () => {
  const onBlurInput = jest.fn();
  const view = render(
    <RteSelectionProvider focusedBlockId="group" onBlurInput={onBlurInput}>
      <RteSelectionFrame
        selectionKey="group"
        ownerId="group"
        context={context}
        menu={menu}
        onSelect={() => {}}
      >
        <RteSelectionFrame
          selectionKey="ticket"
          ownerId="group"
          context={context}
          menu={menu}
          onSelect={() => {}}
        >
          <Text>Ticket</Text>
        </RteSelectionFrame>
      </RteSelectionFrame>
      <ToolbarEdit />
    </RteSelectionProvider>,
    {
      createNodeMock: () => ({
        measureInWindow: (
          cb: (x: number, y: number, width: number, height: number) => void,
        ) => cb(10, 100, 28, 28),
      }),
    },
  );
  const ticketFrame = view.getByText('Ticket').parent!;
  fireEvent(ticketFrame, 'touchStartCapture', touch);
  fireEvent(ticketFrame, 'touchEndCapture', touch);
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
  expect(view.queryByLabelText('Edit block')).toBeNull();
  expect(view.UNSAFE_queryByType(WidgetContextMenuOverlay)).toBeNull();
  mockFrameMeasurements(view, 28, 28);
  fireEvent.press(view.getByLabelText('Toolbar edit'));
  expect(onBlurInput).toHaveBeenCalledTimes(1);
  const overlay = view.UNSAFE_getByType(WidgetContextMenuOverlay);
  act(() => overlay.props.onClosed());
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
  expect(view.UNSAFE_queryByType(WidgetContextMenuOverlay)).toBeNull();
});

it('delegates item selection to the widget host without item-owned event wiring', () => {
  const requestSelect = jest.fn(() => false);
  const view = render(
    <RteSelectionProvider focusedBlockId="owner">
      <RteWidgetProvider
        value={
          {
            mode: 'edit',
            path: ['owner'],
            node: {},
            edit: { requestSelect },
          } as never
        }
      >
        <RteSelectionFrame
          selectionKey="item"
          ownerId="owner"
          context={context}
          menu={menu}
        >
          <Text>Item</Text>
        </RteSelectionFrame>
      </RteWidgetProvider>
    </RteSelectionProvider>,
  );
  const frame = view.getByText('Item').parent!;
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent(frame, 'touchEndCapture', touch);
  expect(requestSelect).toHaveBeenCalledTimes(1);
  expect(view.getByTestId('rte-selection-border')).toBeTruthy();
});

it('does not select a frame while the finger scrolls across it', () => {
  const select = jest.fn();
  const view = render(
    <RteSelectionFrame
      ownerId="group"
      selectionKey="group"
      context={context}
      menu={menu}
      onSelect={select}
    >
      <Text>Content</Text>
    </RteSelectionFrame>,
  );
  const frame = view.getByText('Content').parent!;
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent(frame, 'touchEndCapture', {
    nativeEvent: { pageX: 10, pageY: 80 },
  });
  expect(select).not.toHaveBeenCalled();
});
