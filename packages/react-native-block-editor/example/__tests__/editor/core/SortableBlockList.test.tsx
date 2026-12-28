/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { useRef } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { RteHostProvider } from 'react-native-block-editor/editor/core/context/RteHostContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { EditorEnrichedTextInput } from 'react-native-block-editor/editor/core/text/EnrichedInput';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  GestureDetector,
  GestureStateManager,
  usePanGesture,
} from 'react-native-gesture-handler';

import {
  AnimatedBlockDragPreview,
  BlockDragPreviewHost,
} from '@rte-test/core/BlockDragPreviewHost';
import {
  SortableBlockList,
  useSortableDrag,
} from '@rte-test/core/SortableBlockList';
import { SortableDropIndicator } from '@rte-test/core/SortableDropIndicator';
import {
  BlockTransferContext,
  ROOT_BLOCK_LIST,
  findBlockTransferDestination,
} from '@rte-test/core/blockTransfer';
import { DROP_INDICATOR_MOVE_DURATION } from '@rte-test/core/dropIndicator';
import type { SortableHorizontalViewport } from '@rte-test/core/sortableBlockTypes';
import { useSortableListDrop } from '@rte-test/core/useSortableListDrop';

import { act, fireEvent, render, renderHook } from '@test-harness/rteRender';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: require('react-native').View,
  GestureDetector: ({ children }: React.PropsWithChildren) => children,
  usePanGesture: jest.fn(config => {
    if (config.handlerTag === undefined) config.handlerTag = ++mockGestureTag;
    return config;
  }),
  GestureStateManager: { fail: jest.fn() },
}));
jest.mock('react-native-paper', () => ({
  ...jest.requireActual('react-native-paper'),
  Portal: ({ children }: React.PropsWithChildren) => children,
}));
const animation = jest.requireMock('react-native-reanimated'),
  worklets = jest.requireMock('react-native-worklets');
let mockGestureTag = 0,
  frame: (event: { timeSincePreviousFrame: number }) => void,
  settle: (finished: boolean) => void;
function Item() {
  const drag = useSortableDrag()!;
  return (
    <View>
      <Text>Table body</Text>
      {drag.wrapHandle(<View testID="handle" />)}
    </View>
  );
}
function InputItem() {
  const drag = useSortableDrag()!;
  return (
    <View>
      <EditorEnrichedTextInput
        blockId="cell"
        initialDocument={{
          text: '',
          runs: [],
          style: DEFAULT_EDITOR_TEXT_STYLE,
        }}
        testID="cell-input"
        autoFocus={false}
        onFocus={() => {}}
        onBlur={() => {}}
      />
      {drag.wrapHandle(<View testID="handle" />)}
    </View>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGestureTag = 0;
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  animation.useSharedValue = function useMockSharedValue(value: unknown) {
    return useRef({ value }).current;
  };
  animation.useAnimatedRef = function useMockAnimatedRef() {
    return useRef(null);
  };
  animation.useAnimatedStyle = jest.fn(prepare => prepare());
  animation.useFrameCallback = (callback: typeof frame) => {
    frame = callback;
    return { setActive: jest.fn() };
  };
  animation.measure = () => ({ pageX: 0, pageY: 0, width: 320, height: 100 });
  animation.withTiming = (
    value: number,
    _config: unknown,
    callback?: typeof settle,
  ) => {
    if (callback) settle = callback;
    return value;
  };
  worklets.scheduleOnRN = (
    callback: (...args: unknown[]) => void,
    ...args: unknown[]
  ) => callback(...args);
});
afterEach(() => jest.restoreAllMocks());

it.each([
  {
    side: 'right',
    source: 0,
    initialOffset: 0,
    touchStart: 30,
    touchAtEdge: 50,
    outside: 300,
  },
  {
    side: 'left',
    source: 2,
    initialOffset: 440,
    touchStart: 50,
    touchAtEdge: 29,
    outside: 0,
  },
])(
  'auto-scrolls toward the $side edge and lets the preview leave the viewport',
  ({ side, source, initialOffset, touchStart, touchAtEdge, outside }) => {
    const frames: Array<typeof frame> = [];
    const refs: unknown[] = [];
    const reactions: {
      prepare: () => unknown;
      react: (value: unknown, previous: null) => void;
    }[] = [];
    animation.useFrameCallback = (callback: typeof frame) => {
      frames.push(callback);
      return { setActive: jest.fn() };
    };
    animation.useAnimatedRef = function useMockAnimatedRef() {
      const ref = useRef(null);
      if (!refs.includes(ref)) refs.push(ref);
      return ref;
    };
    jest
      .spyOn(animation, 'useAnimatedReaction')
      .mockImplementation((prepare, react) => {
        reactions.push({
          prepare: prepare as () => unknown,
          react: react as (value: unknown, previous?: null) => void,
        });
      });
    const viewport = {
      ref: { current: null },
      offset: { value: initialOffset },
      gesture: {},
    } as unknown as SortableHorizontalViewport;
    animation.measure = (ref: unknown) => {
      const index = refs.indexOf(ref);
      if (ref === viewport.ref)
        return { pageX: 20, pageY: 100, width: 240, height: 120 };
      if (index === 0) return { pageX: 0, pageY: 0, width: 320, height: 700 };
      if (index === 1)
        return {
          pageX: 20 - viewport.offset.value,
          pageY: 100,
          width: 680,
          height: 120,
        };
      return {
        pageX: 20 + (index - 2) * 230 - viewport.offset.value,
        pageY: 100,
        width: 220,
        height: 120,
      };
    };
    const scrollTo = jest.spyOn(animation, 'scrollTo');
    const view = render(
      <BlockDragPreviewHost>
        <SortableBlockList
          data={['a', 'b', 'c'].map(id => ({ id }))}
          layout="grid"
          horizontalViewport={viewport}
          onDrop={jest.fn()}
          renderItem={() => <Item />}
        />
      </BlockDragPreviewHost>,
    );
    const sourceFrame = frames[source];
    const handle =
      view.UNSAFE_getAllByType(GestureDetector)[2 * source + 1].props.gesture;
    act(() =>
      handle.onActivate({
        absoluteX: touchStart,
        absoluteY: 120,
        handlerTag: handle.handlerTag,
      }),
    );
    const { values } = view.UNSAFE_getByType(AnimatedBlockDragPreview).props;
    act(() => {
      values.ready.value = true;
      reactions.forEach(({ prepare, react }) => react(prepare(), null));
      sourceFrame({ timeSincePreviousFrame: 16 });
    });
    expect(scrollTo).not.toHaveBeenCalled();

    const move = (x: number) =>
      act(() => {
        handle.onUpdate({
          absoluteX: x,
          absoluteY: 145,
          handlerTag: handle.handlerTag,
        });
        sourceFrame({ timeSincePreviousFrame: 16 });
      });
    move(touchAtEdge);
    expect(scrollTo).toHaveBeenCalledWith(
      viewport.ref,
      expect.any(Number),
      0,
      false,
    );
    if (side === 'right')
      expect(viewport.offset.value).toBeGreaterThan(initialOffset);
    else expect(viewport.offset.value).toBeLessThan(initialOffset);

    move(outside);
    if (side === 'right') expect(values.x.value).toBeGreaterThan(260 - 220);
    else expect(values.x.value).toBeLessThan(20);
    expect(values.y.value).toBe(100);
  },
);

const transferLayouts = {
  [ROOT_BLOCK_LIST]: {
    pageX: 0,
    pageY: 0,
    width: 320,
    height: 500,
    rows: [
      { id: 'root-widget', index: 0, y: 0, height: 100 },
      { id: 'owner', index: 1, y: 100, height: 250 },
      { id: 'tail', index: 2, y: 350, height: 150 },
    ],
    count: 3,
  },
  pane: {
    ownerId: 'owner',
    pageX: 0,
    pageY: 200,
    width: 320,
    height: 150,
    rows: [],
    count: 0,
  },
};

it.each([
  [ROOT_BLOCK_LIST, 'root-widget', 20, 220, 'pane', 0],
  ['pane', 'nested-widget', 220, 410, ROOT_BLOCK_LIST, 2],
  ['pane', 'nested-widget', 220, 650, ROOT_BLOCK_LIST, 3],
])(
  'commits the block from %s on release and keeps the preview after the source unmounts',
  (source, id, startY, endY, destination, index) => {
    const frames: Array<typeof frame> = [];
    animation.useFrameCallback = (callback: typeof frame) => {
      frames.push(callback);
      return { setActive: jest.fn() };
    };
    animation.measure = () => ({ pageX: 0, pageY: 0, width: 320, height: 700 });
    const focus = jest.fn();
    const move = jest.fn(() => focus);
    const onDrop = jest.fn();
    const transfer = {
      layouts: { value: transferLayouts },
      activeList: { value: null },
      destination: { value: undefined },
      register: jest.fn(),
      move,
    } as unknown as NonNullable<React.ContextType<typeof BlockTransferContext>>;
    const host = { contentWidth: 320, widgetRegistry: new WidgetRegistry() };
    const screen = (data: { id: string }[]) => (
      <BlockTransferContext.Provider value={transfer}>
        <RteHostProvider value={host}>
          <BlockDragPreviewHost>
            <SortableBlockList
              data={data}
              transferList={{ id: source }}
              canTransfer={() => true}
              onDrop={onDrop}
              renderItem={() => <Item />}
            />
          </BlockDragPreviewHost>
        </RteHostProvider>
      </BlockTransferContext.Provider>
    );
    const view = render(screen([{ id }]));
    const rowFrame = frames[0];
    const gesture = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
    act(() =>
      gesture.onActivate({
        absoluteX: 30,
        absoluteY: startY,
        handlerTag: gesture.handlerTag,
      }),
    );
    act(() =>
      gesture.onUpdate({
        absoluteX: 60,
        absoluteY: endY,
        handlerTag: gesture.handlerTag,
      }),
    );
    act(() => rowFrame({ timeSincePreviousFrame: 16 }));
    expect(transfer.destination.value).toMatchObject({
      id: destination,
      index,
    });
    const release = {
      absoluteX: 60,
      absoluteY: endY,
      handlerTag: gesture.handlerTag,
    };
    act(() => gesture.onDeactivate(release));
    act(() => gesture.onFinalize(release));
    expect(move).toHaveBeenCalledWith(
      source,
      id,
      expect.objectContaining({ id: destination, index }),
    );
    expect(move).toHaveBeenCalledTimes(1);
    expect(onDrop).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();

    view.rerender(screen([]));
    expect(view.queryByText('Table body')).toBeNull();
    expect(view.getByTestId('rte-block-drag-preview')).toBeTruthy();
    act(() => settle(true));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId('rte-block-drag-preview')).toBeNull();
  },
);

it('keeps the last root slot active across the empty space below the list', () => {
  const frames: Array<typeof frame> = [];
  animation.useFrameCallback = (callback: typeof frame) => {
    frames.push(callback);
    return { setActive: jest.fn() };
  };
  let scrollViewRef: unknown;
  animation.useAnimatedRef = function useMockAnimatedRef() {
    const ref = useRef(null);
    scrollViewRef ??= ref;
    return ref;
  };
  animation.measure = (ref: unknown) => ({
    pageX: 0,
    pageY: 0,
    width: 320,
    height: ref === scrollViewRef ? 700 : 500,
  });
  const transfer = {
    layouts: { value: transferLayouts },
    activeList: { value: null },
    destination: { value: undefined },
    register: jest.fn(),
    move: jest.fn(),
  } as unknown as NonNullable<React.ContextType<typeof BlockTransferContext>>;
  const onDrop = jest.fn();
  const view = render(
    <BlockTransferContext.Provider value={transfer}>
      <SortableBlockList
        data={[{ id: 'root-widget' }, { id: 'owner' }, { id: 'tail' }]}
        transferList={{ id: ROOT_BLOCK_LIST }}
        canTransfer={() => true}
        onDrop={onDrop}
        renderItem={() => <Item />}
      />
    </BlockTransferContext.Provider>,
  );
  const gesture = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
  const release = {
    absoluteX: 60,
    absoluteY: 650,
    handlerTag: gesture.handlerTag,
  };
  act(() => {
    gesture.onActivate({ ...release, absoluteY: 20 });
    gesture.onUpdate(release);
    frames[0]({ timeSincePreviousFrame: 16 });
    frames[2]({ timeSincePreviousFrame: 16 });
  });
  const indicator = view.UNSAFE_getByType(SortableDropIndicator);
  expect(indicator.props.indicatorOpacity.value).toBe(1);
  expect(indicator.props.indicatorY.value).toBe(500);
  act(() => gesture.onDeactivate(release));
  expect(onDrop).toHaveBeenCalledWith('root-widget', 2);
  expect(transfer.move).not.toHaveBeenCalled();
});

it('rejects dropping over a tab title, into the moving owner, or outside the document width', () => {
  expect(
    findBlockTransferDestination(
      transferLayouts,
      ROOT_BLOCK_LIST,
      'root-widget',
      60,
      140,
    ),
  ).toBeNull();
  expect(
    findBlockTransferDestination(
      transferLayouts,
      ROOT_BLOCK_LIST,
      'owner',
      60,
      225,
    ),
  ).toBeNull();
  expect(
    findBlockTransferDestination(
      transferLayouts,
      'pane',
      'nested-widget',
      350,
      650,
    ),
  ).toBeNull();
});

it('reserves only focused input touches for native caret gestures while other content and handles stay draggable', () => {
  const view = render(
    <RteHostProvider
      value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
    >
      <SortableBlockList
        data={[{ id: 'table' }, { id: 'image' }]}
        onDrop={jest.fn()}
        renderItem={item =>
          item.id === 'table' ? <InputItem /> : <Text>Image</Text>
        }
      />
    </RteHostProvider>,
  );
  const gestures = () =>
    view.UNSAFE_getAllByType(GestureDetector).map(node => node.props.gesture);
  const touch = (x: number, y: number) => ({
    handlerTag: 77,
    changedTouches: [{ absoluteX: x, absoluteY: y }],
  });
  act(() => gestures()[0].onTouchesDown(touch(40, 20)));
  expect(GestureStateManager.fail).not.toHaveBeenCalled();
  animation.measure = () => ({ pageX: 20, pageY: 10, width: 200, height: 40 });
  fireEvent(view.getByTestId('cell-input'), 'focus');
  const [table, handle, image] = gestures();
  act(() => table.onTouchesDown(touch(12, 20)));
  expect(GestureStateManager.fail).toHaveBeenCalledWith(77);
  jest.mocked(GestureStateManager.fail).mockClear();
  // iOS selection grabbers can start just outside the native input frame.
  act(() => {
    table.onTouchesDown(touch(0, 20));
    image.onTouchesDown(touch(40, 20));
  });
  expect(GestureStateManager.fail).not.toHaveBeenCalled();
  expect(handle.onTouchesDown).toBeUndefined();
  expect([table, handle, image].every(gesture => gesture.enabled)).toBe(true);
  fireEvent(view.getByTestId('cell-input'), 'blur');
  act(() => gestures()[0].onTouchesDown(touch(40, 20)));
  expect(GestureStateManager.fail).not.toHaveBeenCalled();
});

it('keeps unchanged drag context quiet while publishing actual disable changes', () => {
  animation.useScrollOffset = function useUnexpectedScrollOffset() {
    throw new Error(
      'SortableBlockList must not subscribe before owning a ScrollView',
    );
  };
  const observed = jest.fn();
  const Probe = React.memo(function Probe() {
    const scope = useSortableDrag()!;
    observed(scope.disabled);
    return <Text>{scope.disabled ? 'Disabled' : 'Enabled'}</Text>;
  });
  const data = [{ id: 'block' }];
  const onDrop = jest.fn();
  const renderItem = () => <Probe />;
  const host = { contentWidth: 320, widgetRegistry: new WidgetRegistry() };
  const screen = (disabled = false) => (
    <RteHostProvider value={host}>
      <SortableBlockList
        data={data}
        disabled={disabled}
        onDrop={onDrop}
        renderItem={renderItem}
      />
    </RteHostProvider>
  );
  const view = render(screen());
  expect(observed).toHaveBeenCalledTimes(1);
  view.rerender(screen());
  expect(observed).toHaveBeenCalledTimes(1);
  view.rerender(screen(true));
  expect(view.getByText('Disabled')).toBeTruthy();
  expect(observed).toHaveBeenLastCalledWith(true);
  expect(observed).toHaveBeenCalledTimes(2);
});

it('reuses the unchanged sortable row when its sibling changes', () => {
  const first = { id: 'first', title: 'First' };
  const second = { id: 'second', title: 'Second' };
  const onDrop = jest.fn();
  const renderItem = jest.fn((item: typeof first) => <Text>{item.title}</Text>);
  const screen = (data: (typeof first)[]) => (
    <SortableBlockList data={data} onDrop={onDrop} renderItem={renderItem} />
  );
  const view = render(screen([first, second]));
  renderItem.mockClear();

  const changed = { ...second, title: 'Updated' };
  view.rerender(screen([first, changed]));

  expect(renderItem.mock.calls).toEqual([[changed, undefined]]);
  expect(view.getByText('First')).toBeTruthy();
  expect(view.getByText('Updated')).toBeTruthy();

  renderItem.mockClear();
  const inserted = { id: 'inserted', title: 'Inserted' };
  view.rerender(screen([inserted, first, changed]));
  expect(renderItem.mock.calls).toEqual([[inserted, undefined]]);
});

it('passes the new index to existing rows after inserting a block', () => {
  const first = { id: 'first' };
  const inserted = { id: 'inserted' };
  const onDrop = jest.fn();
  const renderItem = (item: typeof first, index: number) => (
    <Text>{`${item.id}: ${index}`}</Text>
  );
  const view = render(
    <SortableBlockList
      data={[first]}
      onDrop={onDrop}
      renderIndexedItem={renderItem}
    />,
  );
  view.rerender(
    <SortableBlockList
      data={[inserted, first]}
      onDrop={onDrop}
      renderIndexedItem={renderItem}
    />,
  );

  expect(view.getByText('inserted: 0')).toBeTruthy();
  expect(view.getByText('first: 1')).toBeTruthy();
});

it('keeps the drop callback stable and resolves its delta from the latest order', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  const originalDrop = jest.fn();
  const updatedDrop = jest.fn();
  const { result, rerender } = renderHook(
    ({
      data,
      onDrop,
    }: {
      data: { id: string }[];
      onDrop: typeof originalDrop;
    }) => useSortableListDrop(data, onDrop),
    { initialProps: { data: [a, b], onDrop: originalDrop } },
  );
  const drop = result.current;

  rerender({ data: [b, a], onDrop: updatedDrop });
  expect(result.current).toBe(drop);
  drop(a.id, 0);

  expect(originalDrop).not.toHaveBeenCalled();
  expect(updatedDrop).toHaveBeenCalledWith('a', -1);
});

it.each([false, true])(
  'restores the shared drag session only after the child settles (canceled=%s)',
  canceled => {
    const finish = jest.fn((focusDroppedBlock?: () => void) =>
      focusDroppedBlock?.(),
    );
    const onDragStart = jest.fn(() => finish);
    const view = render(
      <RteHostProvider
        value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
      >
        <SortableBlockList
          data={[{ id: 'group' }]}
          onDragStart={onDragStart}
          onDrop={jest.fn()}
          renderItem={() => (
            <>
              <Item />
              <SortableBlockList
                data={[{ id: 'ticket' }]}
                handleOnly={() => true}
                onDrop={jest.fn()}
                renderItem={() => <Item />}
              />
            </>
          )}
        />
      </RteHostProvider>,
    );
    const [body, parentHandle, childBody, childHandle] = view
      .UNSAFE_getAllByType(GestureDetector)
      .map(node => node.props.gesture);
    expect(body.activateAfterLongPress).toBe(400);
    expect(parentHandle.block).toEqual([body]);
    expect(childBody.enabled).toBe(false);
    expect(childHandle.enabled).toBe(true);
    expect(childHandle.activateAfterLongPress).toBe(0);
    expect(childHandle.block).toContain(body);
    expect(childHandle.block).toHaveLength(2);
    expect(childHandle.onTouchesDown).toBeUndefined();
    expect(onDragStart).not.toHaveBeenCalled();
    expect(Keyboard.dismiss).not.toHaveBeenCalled();
    act(() =>
      childHandle.onActivate({ absoluteX: 30, absoluteY: 30, handlerTag: 200 }),
    );
    // iOS can still emit the enclosing body's delayed ACTIVE after native blocking.
    act(() =>
      body.onActivate({ absoluteX: 30, absoluteY: 30, handlerTag: 100 }),
    );
    expect(GestureStateManager.fail).toHaveBeenCalledWith(100);
    act(() => body.onDeactivate({ canceled: true, handlerTag: 100 }));
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
    expect(onDragStart.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(Keyboard.dismiss).mock.invocationCallOrder[0],
    );
    expect(view.getAllByTestId('rte-block-drag-preview')).toHaveLength(1);
    act(() => childHandle.onDeactivate({ canceled, handlerTag: 200 }));
    expect(finish).not.toHaveBeenCalled();
    act(() => frame({ timeSincePreviousFrame: 16 }));
    expect(finish).not.toHaveBeenCalled();
    act(() => settle(true));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledWith(undefined);
  },
);

it('ignores the same item body timer and cancellation while its handle owns the drag', () => {
  const onDragEnd = jest.fn();
  const finish = jest.fn((focusDroppedBlock?: () => void) =>
    focusDroppedBlock?.(),
  );
  const onDragStart = jest.fn(() => finish);
  const view = render(
    <RteHostProvider
      value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
    >
      <SortableBlockList
        data={[{ id: 'block' }]}
        onDragStart={onDragStart}
        onDrop={jest.fn()}
        onDragEnd={onDragEnd}
        renderItem={() => <Item />}
      />
    </RteHostProvider>,
  );
  const [body, handle] = view
    .UNSAFE_getAllByType(GestureDetector)
    .map(node => node.props.gesture);
  act(() => handle.onActivate({ handlerTag: 2, absoluteX: 30, absoluteY: 30 }));
  act(() => body.onActivate({ handlerTag: 1, absoluteX: 30, absoluteY: 30 }));
  expect(GestureStateManager.fail).toHaveBeenCalledWith(1);
  act(() => body.onDeactivate({ handlerTag: 1, canceled: true }));
  act(() => handle.onUpdate({ handlerTag: 2, absoluteX: 40, absoluteY: 80 }));
  act(() => handle.onDeactivate({ handlerTag: 2, canceled: false }));
  expect(finish).not.toHaveBeenCalled();
  expect(onDragEnd).not.toHaveBeenCalled();
  act(() => frame({ timeSincePreviousFrame: 16 }));
  expect(finish).not.toHaveBeenCalled();
  act(() => settle(true));
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish).toHaveBeenCalledWith(expect.any(Function));
  expect(onDragStart).toHaveBeenCalledTimes(1);
  expect(onDragEnd).toHaveBeenCalledTimes(1);
  expect(onDragEnd).toHaveBeenCalledWith('block');
});

it.each([false, true])(
  'keeps the first release result through a late duplicate until settling (canceled=%s)',
  canceled => {
    const onDrop = jest.fn();
    const onDragEnd = jest.fn();
    const view = render(
      <RteHostProvider
        value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
      >
        <SortableBlockList
          data={[{ id: 'table' }]}
          onDrop={onDrop}
          onDragEnd={onDragEnd}
          renderItem={() => <Item />}
        />
      </RteHostProvider>,
    );
    const detectors = view.UNSAFE_getAllByType(GestureDetector);
    expect(
      detectors.map(node => node.props.gesture.activateAfterLongPress),
    ).toEqual([400, 0]);
    const gesture = jest.mocked(usePanGesture).mock.calls[0][0]!;
    expect(gesture.enabled).toBe(true);
    act(() =>
      gesture.onActivate!({
        handlerTag: 1,
        absoluteX: 30,
        absoluteY: 30,
      } as never),
    );
    act(() => gesture.onFinalize!({ handlerTag: 1, canceled } as never));
    act(() =>
      gesture.onDeactivate!({ handlerTag: 1, canceled: !canceled } as never),
    );
    expect(onDragEnd).not.toHaveBeenCalled();
    act(() => frame({ timeSincePreviousFrame: 16 }));
    expect(onDragEnd).not.toHaveBeenCalled();
    act(() => settle(true));
    expect(onDrop).not.toHaveBeenCalled();
    if (canceled) expect(onDragEnd).not.toHaveBeenCalled();
    else expect(onDragEnd).toHaveBeenCalledWith('table');
  },
);

it('keeps an unscaled preview until the return progress finishes even when scale timing completes immediately', () => {
  jest.useFakeTimers();
  const originalReaction = animation.useAnimatedReaction;
  const originalSharedValue = animation.useSharedValue;
  const originalTiming = animation.withTiming;
  const originalAnimatedRef = animation.useAnimatedRef;
  const reactions: Array<{
    prepare: () => unknown;
    react: (value: unknown) => void;
  }> = [];
  type Timing = {
    timingTarget: number;
    duration: number;
    callback?: (finished: boolean) => void;
  };
  animation.useSharedValue = function useMockSharedValue(initial: unknown) {
    const ref = useRef<{ value: unknown } | null>(null);
    if (!ref.current) {
      let current = initial;
      ref.current = {
        get value() {
          return current;
        },
        set value(next: unknown) {
          if (next && typeof next === 'object' && 'timingTarget' in next) {
            const timing = next as Timing;
            // Match Reanimated valueSetter: same-value timing completes now.
            if (current === timing.timingTarget) {
              timing.callback?.(true);
              return;
            }
            setTimeout(() => {
              current = timing.timingTarget;
              timing.callback?.(true);
            }, timing.duration);
          } else current = next;
        },
      };
    }
    return ref.current;
  };
  animation.withTiming = (
    timingTarget: number,
    { duration }: { duration: number },
    callback?: Timing['callback'],
  ): Timing => ({ timingTarget, duration, callback });
  animation.useAnimatedReaction = (
    prepare: () => unknown,
    react: (value: unknown) => void,
  ) =>
    reactions.push({
      prepare: prepare as () => unknown,
      react: react as (value: unknown, previous?: null) => void,
    });
  let scrollViewRef: unknown;
  animation.useAnimatedRef = function useMockAnimatedRef() {
    const ref = useRef(null);
    scrollViewRef ??= ref;
    return ref;
  };
  animation.measure = (ref: unknown) => ({
    pageX: 10,
    pageY: 100,
    width: 320,
    height: ref === scrollViewRef ? 600 : 28,
  });
  const keyboard = jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  try {
    const onDragEnd = jest.fn();
    const view = render(
      <RteHostProvider
        value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
      >
        <SortableBlockList
          data={[{ id: 'block' }]}
          onDrop={jest.fn()}
          onDragEnd={onDragEnd}
          renderItem={() => <Item />}
        />
      </RteHostProvider>,
    );
    const handle = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
    act(() => handle.onActivate({ absoluteX: 320, absoluteY: 110 }));
    const preview = view.getByTestId('rte-block-drag-preview');
    const border = preview.findAllByType(View).at(-1)!;
    expect(StyleSheet.flatten(border.props.style)).toEqual(
      expect.objectContaining({
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      }),
    );
    fireEvent(view.getByTestId('rte-block-drag-preview'), 'layout');
    act(() => {
      reactions[0].react(reactions[0].prepare());
      jest.advanceTimersByTime(180);
      handle.onUpdate({ absoluteX: 330, absoluteY: 160 });
      frame({ timeSincePreviousFrame: 16 });
      handle.onDeactivate({ canceled: false });
      frame({ timeSincePreviousFrame: 16 });
    });
    expect(view.getByTestId('rte-block-drag-preview')).toBeTruthy();
    expect(onDragEnd).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(349));
    expect(view.getByTestId('rte-block-drag-preview')).toBeTruthy();
    expect(onDragEnd).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(view.queryByTestId('rte-block-drag-preview')).toBeNull();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith('block');
  } finally {
    animation.useAnimatedReaction = originalReaction;
    animation.useSharedValue = originalSharedValue;
    animation.withTiming = originalTiming;
    animation.useAnimatedRef = originalAnimatedRef;
    keyboard.mockRestore();
    jest.useRealTimers();
  }
});

it.each<[number, number | undefined, number]>([
  [28, undefined, 1],
  [200, undefined, 1],
  [201, undefined, 0.6],
  [100, 250, 1],
  [600, undefined, 0.6],
  [2100, undefined, 0.6],
])(
  'shrinks against the full viewport after dismissing the keyboard (height=%s, keyboardTop=%s)',
  (height, keyboardTop, expectedScale) => {
    const reactions: Array<{
      prepare: () => unknown;
      react: (value: unknown) => void;
    }> = [];
    const originalReaction = animation.useAnimatedReaction;
    animation.useAnimatedReaction = (
      prepare: () => unknown,
      react: (value: unknown) => void,
    ) =>
      reactions.push({
        prepare: prepare as () => unknown,
        react: react as (value: unknown, previous?: null) => void,
      });
    animation.withTiming = jest.fn(animation.withTiming);
    let scrollViewRef: unknown;
    animation.useAnimatedRef = function useMockAnimatedRef() {
      const ref = useRef(null);
      scrollViewRef ??= ref;
      return ref;
    };
    animation.measure = (ref: unknown) => ({
      pageX: 10,
      pageY: 100,
      width: 320,
      height: ref === scrollViewRef ? 600 : height,
    });
    const keyboard = jest
      .spyOn(Keyboard, 'metrics')
      .mockReturnValue(
        keyboardTop === undefined
          ? undefined
          : { screenX: 0, screenY: keyboardTop, width: 320, height: 300 },
      );
    try {
      const view = render(
        <RteHostProvider
          value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
        >
          <SortableBlockList
            data={[{ id: 'block' }]}
            onDrop={jest.fn()}
            renderItem={() => <Item />}
          />
        </RteHostProvider>,
      );
      const handle = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
      act(() => handle.onActivate({ absoluteX: 320, absoluteY: 110 }));
      fireEvent(view.getByTestId('rte-block-drag-preview'), 'layout');
      act(() => reactions[0].react(reactions[0].prepare()));
      expect(animation.withTiming).toHaveBeenCalledWith(expectedScale, {
        duration: 180,
      });
      act(() => frame({ timeSincePreviousFrame: 16 }));
      const previewStyle = animation.useAnimatedStyle.mock.calls
        .map(([prepare]: [(...args: never[]) => unknown]) => prepare)
        .find((prepare: () => unknown) => {
          const style = prepare() as {
            transform?: Array<Record<string, unknown>>;
          };
          return (
            Array.isArray(style?.transform) &&
            style.transform[0]?.translateX !== undefined
          );
        });
      expect(previewStyle).toBeDefined();
      const previewHeight = Math.min(height, 200 / expectedScale);
      expect(previewStyle().height).toBe(previewHeight);
      if (expectedScale === 1) {
        expect(previewStyle().transform).toEqual([
          { translateX: 10 },
          { translateY: 100 },
          { scale: 1 },
        ]);
        act(() => {
          handle.onUpdate({ absoluteX: 325, absoluteY: 150 });
          frame({ timeSincePreviousFrame: 16 });
        });
        expect(previewStyle().transform).toEqual([
          { translateX: 15 },
          { translateY: 140 },
          { scale: 1 },
        ]);
      } else {
        expect(previewStyle().transform).toEqual([
          { translateX: 160 },
          { translateY: 110 - previewHeight / 2 },
          { scale: expectedScale },
        ]);
      }
    } finally {
      animation.useAnimatedReaction = originalReaction;
      keyboard.mockRestore();
    }
  },
);

it.each<[number | undefined, number, 'up' | 'down' | 'none']>([
  [undefined, 660, 'down'],
  [400, 330, 'none'],
  [400, 450, 'none'],
  [238, 170, 'up'],
  [400, 110, 'up'],
  [400, 220, 'none'],
])(
  'auto-scrolls against the full viewport after keyboard dismissal (keyboardTop=%s, pointer=%s)',
  (keyboardTop, pointerY, direction) => {
    let scrollViewRef: unknown;
    animation.useAnimatedRef = function useMockAnimatedRef() {
      const ref = useRef(null);
      scrollViewRef ??= ref;
      return ref;
    };
    animation.measure = (ref: unknown) => ({
      pageX: 0,
      pageY: 100,
      width: 320,
      height: ref === scrollViewRef ? 600 : 28,
    });
    const keyboard = jest
      .spyOn(Keyboard, 'metrics')
      .mockReturnValue(
        keyboardTop === undefined
          ? undefined
          : { screenX: 0, screenY: keyboardTop, width: 320, height: 300 },
      );
    try {
      const view = render(
        <RteHostProvider
          value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
        >
          <SortableBlockList
            data={[{ id: 'text' }]}
            onDrop={jest.fn()}
            scrollOffsetRef={{ current: 250 }}
            renderItem={() => <Item />}
          />
        </RteHostProvider>,
      );
      const handle = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
      act(() => {
        handle.onActivate({ absoluteX: 310, absoluteY: 120 });
        handle.onUpdate({ absoluteX: 310, absoluteY: pointerY });
      });
      act(() => frame({ timeSincePreviousFrame: 16 }));
      if (direction === 'none') {
        expect(animation.scrollTo).not.toHaveBeenCalled();
      } else {
        expect(animation.scrollTo).toHaveBeenCalled();
        const nextY = animation.scrollTo.mock.calls.at(-1)[2];
        if (direction === 'down') expect(nextY).toBeGreaterThan(250);
        else expect(nextY).toBeLessThan(250);
      }
    } finally {
      keyboard.mockRestore();
    }
  },
);

it('uses side and row droplines when dragging across adjacent flow slots', () => {
  const frames: Array<typeof frame> = [];
  const refs: unknown[] = [];
  animation.useFrameCallback = (callback: typeof frame) => {
    frames.push(callback);
    return { setActive: jest.fn() };
  };
  animation.useAnimatedRef = function useMockAnimatedRef() {
    const ref = useRef(null);
    if (!refs.includes(ref)) refs.push(ref);
    return ref;
  };
  animation.measure = (ref: unknown) => {
    const isCard = ref === refs[3] || ref === refs[4];
    return {
      pageX: ref === refs[4] ? 160 : 0,
      pageY: isCard ? 48 : 0,
      width: isCard ? 160 : 320,
      height: isCard ? 180 : ref === refs[2] ? 36 : 228,
    };
  };
  const onDrop = jest.fn();
  const view = render(
    <SortableBlockList
      layout="flow"
      data={['heading', 'left', 'right'].map(id => ({ id }))}
      getFlowSlot={({ id }) =>
        id === 'heading'
          ? undefined
          : {
              style: { width: 160 },
              first: id === 'left',
              siblingId: id === 'left' ? 'right' : 'left',
            }
      }
      onDrop={onDrop}
      renderItem={() => <Item />}
    />,
  );
  const handle = view.UNSAFE_getAllByType(GestureDetector)[1].props.gesture;
  const indicator = view.UNSAFE_getByType(SortableDropIndicator).props;
  act(() =>
    handle.onActivate({
      absoluteX: 30,
      absoluteY: 18,
      handlerTag: handle.handlerTag,
    }),
  );
  const move = (absoluteX: number, absoluteY: number) => {
    act(() => {
      handle.onUpdate({ absoluteX, absoluteY, handlerTag: handle.handlerTag });
      frames[2]({ timeSincePreviousFrame: 16 });
    });
  };
  move(180, 90);
  expect(indicator.gridIndicator.value).toEqual({ x: 319, y: 48, height: 180 });
  move(30, 72);
  expect(indicator.gridIndicator.value).toBeNull();
  expect(indicator.indicatorY.value).toBe(48);
  move(30, 190);
  expect(indicator.gridIndicator.value).toBeNull();
  expect(indicator.indicatorY.value).toBe(228);
  act(() => handle.onDeactivate({ handlerTag: handle.handlerTag }));
  expect(onDrop).toHaveBeenCalledWith('heading', 2);
});

it('crosses the neighboring column midpoint from the left handle and keeps the drop outside the grid', () => {
  const frames: Array<typeof frame> = [];
  const refs: unknown[] = [];
  animation.useFrameCallback = (callback: typeof frame) => {
    frames.push(callback);
    return { setActive: jest.fn() };
  };
  animation.useAnimatedRef = function useMockAnimatedRef() {
    const ref = useRef(null);
    if (!refs.includes(ref)) refs.push(ref);
    return ref;
  };
  let committed = false;
  animation.measure = (ref: unknown) => {
    // scroll, list bounds, heading, left card, right card.
    const isCard = ref === refs[3] || ref === refs[4];
    return {
      pageX: ref === refs[4] || (committed && ref === refs[3]) ? 166 : 0,
      pageY: isCard && !committed ? 48 : 0,
      width: isCard ? 154 : 320,
      height: isCard ? 180 : ref === refs[2] ? 36 : 228,
    };
  };
  const onDrop = jest.fn();
  const onDragEnd = jest.fn();
  const getItemStyle = (item: { id: string }) => ({
    width: item.id === 'heading' ? 320 : 154,
  });
  const screen = (ids: string[]) => (
    <SortableBlockList
      layout="grid"
      gap={12}
      data={ids.map(id => ({ id }))}
      getItemStyle={getItemStyle}
      canDrag={item => item.id !== 'heading'}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      renderItem={() => <Item />}
    />
  );
  const timing = (animation.withTiming = jest.fn(animation.withTiming));
  const view = render(screen(['heading', 'left', 'right']));
  const headingFrame = frames[0];
  const sourceFrame = frames[1];
  const targetFrame = frames[2];
  const handle = view.UNSAFE_getAllByType(GestureDetector)[3].props.gesture;
  const indicator = view.UNSAFE_getByType(SortableDropIndicator).props;
  act(() =>
    handle.onActivate({
      absoluteX: 30,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    }),
  );
  act(() => {
    handle.onUpdate({
      absoluteX: 30,
      absoluteY: 18,
      handlerTag: handle.handlerTag,
    });
    headingFrame({ timeSincePreviousFrame: 16 });
  });
  act(() => {
    handle.onUpdate({
      absoluteX: 180,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    });
    targetFrame({ timeSincePreviousFrame: 16 });
  });
  expect(indicator.gridIndicator.value).toEqual({ x: 160, y: 48, height: 180 });
  act(() => {
    handle.onUpdate({
      absoluteX: 198,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    });
    targetFrame({ timeSincePreviousFrame: 16 });
  });
  expect(indicator.gridIndicator.value).toEqual({ x: 319, y: 48, height: 180 });
  act(() => {
    handle.onUpdate({
      absoluteX: 180,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    });
    targetFrame({ timeSincePreviousFrame: 16 });
  });
  act(() => {
    handle.onUpdate({
      absoluteX: 340,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    });
    targetFrame({ timeSincePreviousFrame: 16 });
    handle.onDeactivate({
      absoluteX: 340,
      absoluteY: 88,
      handlerTag: handle.handlerTag,
    });
  });
  expect(
    timing.mock.calls.filter(([value]) => typeof value === 'object'),
  ).toEqual([
    [
      { x: 160, y: 48, height: 180 },
      { duration: DROP_INDICATOR_MOVE_DURATION },
    ],
    [
      { x: 319, y: 48, height: 180 },
      { duration: DROP_INDICATOR_MOVE_DURATION },
    ],
    [
      { x: 160, y: 48, height: 180 },
      { duration: DROP_INDICATOR_MOVE_DURATION },
    ],
    [
      { x: 319, y: 48, height: 180 },
      { duration: DROP_INDICATOR_MOVE_DURATION },
    ],
  ]);
  expect(onDrop).toHaveBeenCalledWith('left', 1, { id: 'right', after: true });
  committed = true;
  view.rerender(screen(['right', 'left']));
  act(() => sourceFrame({ timeSincePreviousFrame: 16 }));
  expect(onDragEnd).not.toHaveBeenCalled();
  act(() => settle(true));
  expect(onDragEnd).toHaveBeenCalledWith('left');
});
