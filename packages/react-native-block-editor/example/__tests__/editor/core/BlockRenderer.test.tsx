/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { rteI18n } from 'react-native-block-editor';
import { EDITOR_DRAG_HANDLE_GUTTER_WIDTH } from 'react-native-block-editor/editor/constants';
import { EditorDocument } from 'react-native-block-editor/editor/core/EditorDocument';
import {
  EditorBlockRegistryProvider,
  useBlockRegistry,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorCommandsProvider } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import {
  RteHostProvider,
  useOptionalRteHost,
} from 'react-native-block-editor/editor/core/context/RteHostContext';
import {
  RteWidgetProvider,
  useOptionalRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import type { WidgetHostContext } from 'react-native-block-editor/editor/core/registry/types';
import type { ReactTestInstance } from 'react-test-renderer';

import { BlockRenderer } from '@rte-test/core/BlockRenderer';
import { RteSelectionFrame } from '@rte-test/core/selection-menu/RteSelectionFrame';
import { act, fireEvent, render } from '@testing-library/react-native';

import { AppPressable } from '@package-test/components/atoms/ui/AppPressable';

const CONTENT_WIDTH = 320;

const mockWrapDragHandle = jest.fn((children: React.ReactElement) => (
  <View testID="text-drag-gesture">{children}</View>
));
const mockReserveSelection = jest.fn(() => jest.fn());
const mockDragScope = {
  disabled: false,
  wrapHandle: mockWrapDragHandle,
  reserveSelection: mockReserveSelection,
};
jest.mock('@rte-test/core/SortableBlockList', () => ({
  ...jest.requireActual('@rte-test/core/SortableBlockList'),
  useSortableDrag: () => mockDragScope,
}));

function setup(
  widgetKey = 'interactive',
  { nested = false, selected = false, dragHandle = false } = {},
) {
  const onFocusCursor = jest.fn();
  const onToggle = jest.fn();
  const onSelect = jest.fn();
  let latestRegistry: ReturnType<typeof useBlockRegistry>;
  function RegistryProbe() {
    const registry = useBlockRegistry();
    React.useLayoutEffect(() => {
      latestRegistry = registry;
    }, [registry]);
    return null;
  }

  function InteractiveWidget() {
    const [open, setOpen] = useState(false);
    return (
      <View>
        <AppPressable
          accessibilityLabel="Toggle widget"
          accessibilityRole="button"
          onPress={() => {
            setOpen(value => !value);
            onToggle();
          }}
        >
          <Text>{open ? 'Open' : 'Closed'}</Text>
        </AppPressable>
      </View>
    );
  }

  const registry = new WidgetRegistry();
  registry.register({
    key: widgetKey,
    wireType: widgetKey,
    decode: () => ({}),
    encode: () => ({ type: widgetKey }),
    component: InteractiveWidget,
    selectionControls: () => ({ dragHandle }),
  });
  const updateBlocks = jest.fn();
  const setFocusedBlockId = jest.fn();
  const block = { data: {}, id: 'block-1', widgetKey };
  const [instance] = new EditorDocument([block], () => registry).getOrder();
  const renderer = (
    <BlockRenderer
      instance={instance}
      block={block}
      isSelected={selected}
      onFocusCursor={onFocusCursor}
      onSelect={onSelect}
    />
  );
  const view = render(
    <EditorBlockRegistryProvider widgetRegistry={registry}>
      <EditorCommandsProvider
        value={{
          blocks: [block],
          updateBlocks,
          setHasChangesTrue: jest.fn(),
          focusedBlockId: null,
          setFocusedBlockId,
          deleteSelectedBlock: jest.fn(),
          moveBlock: jest.fn(),
          focusNonTextBlock: jest.fn(),
        }}
      >
        <RegistryProbe />
        {nested ? (
          <RteWidgetProvider
            value={{
              mode: 'edit',
              depth: 0,
              isLast: true,
              node: { type: 'container' },
              nodeKey: 'container',
              path: ['container'],
            }}
          >
            {renderer}
          </RteWidgetProvider>
        ) : (
          renderer
        )}
      </EditorCommandsProvider>
    </EditorBlockRegistryProvider>,
    {
      wrapper: ({ children }) => (
        <I18nextProvider i18n={rteI18n}>{children}</I18nextProvider>
      ),
    },
  );
  return {
    ...view,
    onSelect,
    getRegistry: () => latestRegistry,
    onFocusCursor,
    onToggle,
    updateBlocks,
    setFocusedBlockId,
    block,
  };
}

function setupWidgetMemo() {
  let latestWidget: NonNullable<ReturnType<typeof useOptionalRteWidget>>;
  const Widget = jest.fn(() => {
    latestWidget = useOptionalRteWidget()!;
    const host = useOptionalRteHost();
    const data = latestWidget.edit!.data as { label: string };
    return <Text>{`${data.label}:${host?.contentWidth}`}</Text>;
  });
  const registry = new WidgetRegistry();
  registry.register({
    key: 'probe',
    wireType: 'probe',
    decode: () => ({ label: 'First' }),
    encode: (data: { label: string }) => ({ type: 'probe', text: data.label }),
    component: Widget,
  });
  const block = { id: 'block-1', widgetKey: 'probe', data: { label: 'First' } };
  const other = { id: 'block-2', widgetKey: 'probe', data: { label: 'Other' } };
  const widgetHost: WidgetHostContext = {
    isEditing: false,
    host: { onSelect: jest.fn(), onIndent: jest.fn() },
    values: { defaultTextStyle: { color: '#123456' } },
  };
  const actions = {
    updateBlocks: jest.fn(),
    setHasChangesTrue: jest.fn(),
    setFocusedBlockId: jest.fn(),
    deleteSelectedBlock: jest.fn(),
    moveBlock: jest.fn(),
    focusNonTextBlock: jest.fn(),
  };
  let state = {
    block,
    blocks: [block, other],
    widgetHost,
    host: { widgetRegistry: registry, contentWidth: 320 },
    selected: false,
    isLast: false,
  };
  const model = new EditorDocument([block, other], () => registry);
  const document = () => {
    const { blocks } = state;
    model.replace(blocks);
    return (
      <RteHostProvider value={state.host}>
        <EditorBlockRegistryProvider widgetRegistry={registry}>
          <EditorCommandsProvider
            value={{
              ...actions,
              blocks,
              getBlocks: () => blocks,
              focusedBlockId: null,
            }}
          >
            <BlockRenderer
              instance={
                model
                  .getOrder()
                  .find(instance => instance.id === state.block.id)!
              }
              block={state.block}
              isSelected={state.selected}
              isLast={state.isLast}
              onSelect={widgetHost.host.onSelect}
              widgetHost={state.widgetHost}
            />
          </EditorCommandsProvider>
        </EditorBlockRegistryProvider>
      </RteHostProvider>
    );
  };
  const view = render(document());
  return {
    ...view,
    Widget,
    getWidget: () => latestWidget,
    getState: () => state,
    rerenderDocument: (next: Partial<typeof state>) => {
      state = { ...state, ...next };
      view.rerender(document());
    },
  };
}

/** Include hitSlop: a visually external target can still steal an internal tap. */
function touchRange(target: ReactTestInstance) {
  const style = StyleSheet.flatten(target.props.style);
  const hitSlop = target.props.hitSlop;
  const leftSlop = typeof hitSlop === 'number' ? hitSlop : hitSlop?.left ?? 0;
  const rightSlop = typeof hitSlop === 'number' ? hitSlop : hitSlop?.right ?? 0;
  const left = style.left ?? CONTENT_WIDTH - style.right - style.width;
  return { left: left - leftSlop, right: left + style.width + rightSlop };
}

describe('BlockRenderer cursor touch targets', () => {
  it('keeps side cursor targets outside automatic content selection capture', () => {
    const view = setup('table');
    for (const side of ['left', 'right']) {
      const target = view.getByLabelText(`Select table block (${side} side)`);
      let ancestor = target.parent;
      while (ancestor) {
        expect(ancestor.type).not.toBe(RteSelectionFrame);
        ancestor = ancestor.parent;
      }
      fireEvent.press(target);
      expect(view.onFocusCursor).toHaveBeenLastCalledWith('block-1', side);
    }
    expect(view.onSelect).not.toHaveBeenCalled();
  });
  it('never captures taps inside either content edge, including a button right edge', () => {
    const view = setup();
    const zones = ['left', 'right'].map(side =>
      touchRange(
        view.getByLabelText(`Select interactive block (${side} side)`),
      ),
    );

    // The button can run all the way to the content edge. Its right half must
    // stay interactive, rather than being claimed by the block cursor overlay.
    for (const x of [1, 6, CONTENT_WIDTH - 6, CONTENT_WIDTH - 1]) {
      expect(zones.some(zone => x >= zone.left && x < zone.right)).toBe(false);
    }
  });

  it('keeps both outer gutters available for block cursor focus', () => {
    const view = setup();
    for (const [side, x] of [
      ['left', -8],
      ['right', CONTENT_WIDTH + 8],
    ] as const) {
      const target = view.getByLabelText(
        `Select interactive block (${side} side)`,
      );
      const range = touchRange(target);
      expect(x).toBeGreaterThanOrEqual(range.left);
      expect(x).toBeLessThan(range.right);
      fireEvent.press(target);
      expect(view.onFocusCursor).toHaveBeenLastCalledWith('block-1', side);
    }
    expect(view.onToggle).not.toHaveBeenCalled();
  });

  it('lets an embedded button act without focusing the block cursor', () => {
    const view = setup();
    fireEvent.press(view.getByRole('button', { name: 'Toggle widget' }));
    expect(view.getByText('Open')).toBeTruthy();
    expect(view.onToggle).toHaveBeenCalledTimes(1);
    expect(view.onFocusCursor).not.toHaveBeenCalled();
  });

  it('does not add cursor gutters to text blocks', () => {
    const view = setup('text');
    expect(view.queryByLabelText('Select text block (left side)')).toBeNull();
    expect(view.queryByLabelText('Select text block (right side)')).toBeNull();
  });
});

describe('BlockRenderer text drag handle', () => {
  beforeEach(() => {
    mockWrapDragHandle.mockClear();
    mockReserveSelection.mockClear();
  });

  it('keeps the gesture host mounted when drag-start blur hides the text handle', () => {
    const view = setup('text', { selected: true });
    const blur = jest.fn();
    act(() => {
      view.getRegistry().register({
        id: 'block-1',
        getData: () => ({}),
        getSelection: () => null,
        ref: { current: { blur } },
      } as never);
    });
    expect(view.queryByLabelText('Drag block')).toBeNull();

    act(() => view.getRegistry().setFocusedId('block-1'));
    expect(view.getByLabelText('Drag block')).toBeTruthy();
    const handle = view.getByLabelText('Drag block', {
      includeHiddenElements: true,
    });
    expect(handle.props.pointerEvents).toBe('auto');
    expect(view.getByTestId('text-drag-gesture')).toBeTruthy();
    expect(mockWrapDragHandle).toHaveBeenCalled();
    const gestureHost = view.getByTestId('text-drag-gesture');

    // The real drag-start path blurs and clears the focused region together.
    act(() => view.getRegistry().blurFocusedInput());
    expect(blur).toHaveBeenCalledTimes(1);
    expect(view.queryByLabelText('Drag block')).toBeNull();
    expect(view.getByTestId('text-drag-gesture')).toBe(gestureHost);
    expect(mockReserveSelection).toHaveBeenCalledTimes(1);
    const hiddenHandle = view.getByLabelText('Drag block', {
      includeHiddenElements: true,
    });
    expect(hiddenHandle).toBe(handle);
    // `none` disables UIView.userInteractionEnabled and cancels active touches.
    expect(hiddenHandle.props.pointerEvents).toBe('box-none');

    act(() => view.getRegistry().setFocusedId('other-region'));
    expect(view.queryByLabelText('Drag block')).toBeNull();
    expect(view.getByTestId('text-drag-gesture')).toBe(gestureHost);
  });

  it.each([
    ['text', true],
    ['interactive', false],
  ])(
    'reserves native text gutter for %s only when needed',
    (widgetKey, reserved) => {
      const view = setup(widgetKey, { dragHandle: true, selected: true });
      if (widgetKey !== 'text') {
        expect(view.getByLabelText('Drag block')).toBeTruthy();
      }

      const handle = view.getByTestId('text-drag-gesture');
      const paddings = [];
      for (let parent = handle.parent; parent; parent = parent.parent) {
        paddings.push(StyleSheet.flatten(parent.props.style)?.paddingRight);
      }
      expect(paddings.includes(EDITOR_DRAG_HANDLE_GUTTER_WIDTH)).toBe(reserved);
    },
  );

  it('lets the native input own the text drag gutter while a range is selected', () => {
    const view = setup('text', { selected: true });
    act(() => {
      view.getRegistry().register({
        id: 'block-1',
        getData: () => ({}),
        getSelection: () => ({ start: 1, end: 3 }),
        ref: { current: { blur: jest.fn() } },
      } as never);
      view.getRegistry().setFocusedId('block-1');
    });

    const handle = view.getByLabelText('Drag block', {
      includeHiddenElements: true,
    });
    expect(handle.props.pointerEvents).toBe('none');
    expect(handle.props.accessible).toBe(false);
    expect(handle.props.accessibilityElementsHidden).toBe(true);
  });

  it('never binds a nested text region to its container drag scope', () => {
    const view = setup('text', { nested: true, selected: true });
    act(() => view.getRegistry().setFocusedId('block-1'));
    expect(view.queryByLabelText('Drag block')).toBeNull();
    expect(mockWrapDragHandle).not.toHaveBeenCalled();
    expect(mockReserveSelection).not.toHaveBeenCalled();
    expect(view.getByRole('button', { name: 'Toggle widget' })).toBeTruthy();
  });
});

describe('BlockRenderer widget memo boundary', () => {
  it('skips unchanged widget inputs across reordered commands and fresh host objects', () => {
    const view = setupWidgetMemo();
    const state = view.getState();
    const edit = view.getWidget().edit!;
    view.rerenderDocument({
      blocks: [...state.blocks].reverse(),
      widgetHost: {
        ...state.widgetHost,
        host: { ...state.widgetHost.host },
        values: { ...state.widgetHost.values },
      },
    });
    expect(view.Widget).toHaveBeenCalledTimes(1);
    expect(view.getWidget().edit).toBe(edit);
  });

  it('updates data and selection while retained accessors read the latest document', () => {
    const view = setupWidgetMemo();
    const state = view.getState();
    const getData = view.getWidget().edit!.getData;
    const updateData = view.getWidget().edit!.updateData;
    const block = { ...state.block, data: { label: 'Changed' } };
    view.rerenderDocument({ block, blocks: [state.blocks[1], block] });
    expect(view.Widget).toHaveBeenCalledTimes(2);
    expect(view.getByText('Changed:320')).toBeTruthy();
    expect(view.getWidget().edit!.getData).toBe(getData);
    expect(view.getWidget().edit!.updateData).toBe(updateData);
    expect(getData()).toBe(block.data);

    view.rerenderDocument({ selected: true });
    expect(view.Widget).toHaveBeenCalledTimes(3);
    expect(view.getWidget().edit!.isSelected).toBe(true);
  });

  it('updates declared host callbacks and values when their meaning changes', () => {
    const view = setupWidgetMemo();
    const state = view.getState();
    const onIndent = jest.fn();
    const widgetHost = {
      ...state.widgetHost,
      host: { ...state.widgetHost.host, onIndent },
    };
    view.rerenderDocument({ widgetHost });
    expect(view.Widget).toHaveBeenCalledTimes(2);
    view.getWidget().edit!.environment.host.onIndent?.(1);
    expect(onIndent).toHaveBeenCalledWith(1);

    view.rerenderDocument({
      widgetHost: {
        ...widgetHost,
        values: { ...widgetHost.values, defaultTextStyle: { color: '#f00' } },
      },
    });
    expect(view.Widget).toHaveBeenCalledTimes(3);
    expect(view.getWidget().edit!.environment.values.defaultTextStyle).toEqual({
      color: '#f00',
    });
  });

  it('keeps selection dispatch current without invalidating unchanged widget inputs', () => {
    const view = setupWidgetMemo();
    const state = view.getState();
    const requestSelect = view.getWidget().edit!.requestSelect!;
    const onSelect = jest.fn();
    view.rerenderDocument({
      widgetHost: {
        ...state.widgetHost,
        host: { ...state.widgetHost.host, onSelect },
      },
    });
    expect(view.Widget).toHaveBeenCalledTimes(1);
    act(() => requestSelect());
    expect(onSelect).toHaveBeenCalledWith(state.block.id, undefined);
  });

  it('keeps real ancestor host context updates live through the cached subtree', () => {
    const view = setupWidgetMemo();
    view.rerenderDocument({
      host: { ...view.getState().host, contentWidth: 480 },
    });
    expect(view.Widget).toHaveBeenCalledTimes(2);
    expect(view.getByText('First:480')).toBeTruthy();
  });
});

it('inserts an empty paragraph on the requested side and focuses its fresh identity', () => {
  const view = setup();
  const frame = view.UNSAFE_getByType(RteSelectionFrame);
  const items = frame.props
    .menu(frame.props.context)
    .find((item: { key: string }) => item.key === 'add-line').children;
  for (const [key, expected] of [
    ['add-line-above', 0],
    ['add-line-below', 1],
  ] as const) {
    items.find((item: { key: string }) => item.key === key).onPress();
    const updater = view.updateBlocks.mock.calls.at(-1)![0];
    const result = updater([view.block]);
    expect(result[expected]).toMatchObject({
      widgetKey: 'text',
      data: { text: '' },
    });
    expect(result[1 - expected]).toBe(view.block);
    expect(view.setFocusedBlockId).toHaveBeenLastCalledWith(
      result[expected].id,
    );
  }
});

it('delegates keyboard handoff without directly blurring the previous input', () => {
  const view = setup();
  const blur = jest.fn();
  act(() => {
    view.getRegistry().register({
      id: 'previous',
      getData: () => ({}),
      getSelection: () => null,
      ref: { current: { blur } },
    } as never);
    view.getRegistry().setFocusedId('previous');
  });
  act(() => view.UNSAFE_getByType(RteSelectionFrame).props.onSelect());
  expect(blur).not.toHaveBeenCalled();
  expect(view.onSelect).toHaveBeenCalledWith('block-1', undefined);
});

it('preserves table cell focus on capture and allows explicit parent selection without blurring', () => {
  const view = setup('table');
  const blur = jest.fn();
  view
    .UNSAFE_getByType(RteWidgetProvider)
    .props.value.edit.runtime.createRegion('inner', []);
  act(() => {
    view.getRegistry().register({
      id: 'inner',
      getData: () => ({}),
      getSelection: () => null,
      ref: { current: { blur } },
    } as never);
    view.getRegistry().setFocusedId('inner');
  });
  act(() => view.UNSAFE_getByType(RteSelectionFrame).props.onSelect());
  expect(blur).not.toHaveBeenCalled();
  expect(view.onSelect).not.toHaveBeenCalled();
  expect(view.getRegistry().focusedId).toBe('inner');

  act(() => view.UNSAFE_getByType(RteSelectionFrame).props.onSelect(true));
  expect(view.onSelect).toHaveBeenCalledWith('block-1', undefined);
  expect(blur).not.toHaveBeenCalled();
  expect(view.getRegistry().focusedId).toBe('inner');
});
