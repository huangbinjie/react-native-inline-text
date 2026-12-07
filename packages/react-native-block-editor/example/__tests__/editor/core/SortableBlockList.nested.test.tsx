/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import { RteHostProvider } from 'react-native-block-editor/editor/core/context/RteHostContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import {
  GestureDetector,
  GestureStateManager,
} from 'react-native-gesture-handler';

import {
  SortableBlockList,
  useSortableDrag,
} from '@rte-test/core/SortableBlockList';

import { act, fireEvent, render } from '@test-harness/rteRender';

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

const animation = jest.requireMock('react-native-reanimated');
const worklets = jest.requireMock('react-native-worklets');
let mockGestureTag = 0;
type FrameCallback = (event: { timeSincePreviousFrame: number }) => void;
let settle: (finished: boolean) => void;

function Item() {
  const drag = useSortableDrag()!;
  return (
    <View>
      <Text>Table body</Text>
      {drag.wrapHandle(<View testID="handle" />)}
    </View>
  );
}

function setupNestedBodyGestures() {
  const frames: FrameCallback[] = [];
  animation.useFrameCallback = (callback: FrameCallback) => {
    frames.push(callback);
    return { setActive: jest.fn() };
  };
  const finish = jest.fn();
  const view = render(
    <RteHostProvider
      value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
    >
      <SortableBlockList
        data={[{ id: 'group' }]}
        onDragStart={() => finish}
        onDrop={jest.fn()}
        renderItem={() => (
          <>
            <Item />
            <SortableBlockList
              data={[{ id: 'ticket' }]}
              onDrop={jest.fn()}
              renderItem={() => <Item />}
            />
          </>
        )}
      />
    </RteHostProvider>,
  );
  const [parentBody, , childBody, childHandle] = view
    .UNSAFE_getAllByType(GestureDetector)
    .map(node => node.props.gesture);
  return { ...view, parentBody, childBody, childHandle, frames, finish };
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

it.each([false, true])(
  'routes body pickup to the selected hierarchy even when the parent timer fires first (parentSelected=%s)',
  parentSelected => {
    const frames: FrameCallback[] = [];
    animation.useFrameCallback = (callback: FrameCallback) => {
      frames.push(callback);
      return { setActive: jest.fn() };
    };
    const finish = jest.fn((focusDroppedBlock?: () => void) =>
      focusDroppedBlock?.(),
    );
    const parentEnd = jest.fn();
    const ticketEnd = jest.fn();
    const view = render(
      <RteHostProvider
        value={{ contentWidth: 320, widgetRegistry: new WidgetRegistry() }}
      >
        <SortableBlockList
          data={[{ id: 'group' }]}
          onDragStart={() => finish}
          onDragEnd={parentEnd}
          onDrop={jest.fn()}
          renderItem={() => (
            <>
              <Item />
              <SortableBlockList
                data={[{ id: 'ticket' }]}
                handleOnly={() => parentSelected}
                onDragEnd={ticketEnd}
                onDrop={jest.fn()}
                renderItem={() => <Item />}
              />
            </>
          )}
        />
      </RteHostProvider>,
    );
    const gestures = view
      .UNSAFE_getAllByType(GestureDetector)
      .map(node => node.props.gesture);
    const parentBody = gestures[0];
    expect(gestures).toHaveLength(4);
    const childBody = gestures[2];
    const childHandle = gestures[3];
    expect(childBody.enabled).toBe(!parentSelected);
    expect(childHandle.enabled).toBe(true);
    let activeBody = parentBody;
    let activeTag = parentBody.handlerTag;
    if (!parentSelected) {
      expect(childBody.block).toContain(parentBody);
      act(() =>
        childBody.onTouchesDown({
          handlerTag: childBody.handlerTag,
          changedTouches: [{ absoluteX: 30, absoluteY: 30 }],
        }),
      );
      expect(Keyboard.dismiss).not.toHaveBeenCalled();
      // Both bodies have a 400ms timer; native scheduling may deliver the parent first.
      act(() =>
        parentBody.onActivate({
          handlerTag: parentBody.handlerTag,
          absoluteX: 30,
          absoluteY: 30,
        }),
      );
      expect(GestureStateManager.fail).toHaveBeenCalledWith(
        parentBody.handlerTag,
      );
      activeBody = childBody;
      activeTag = childBody.handlerTag;
    }
    act(() =>
      activeBody.onActivate({
        handlerTag: activeTag,
        absoluteX: 30,
        absoluteY: 30,
      }),
    );
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
    expect(view.getAllByTestId('rte-block-drag-preview')).toHaveLength(1);
    act(() =>
      activeBody.onDeactivate({ handlerTag: activeTag, canceled: false }),
    );
    expect(finish).not.toHaveBeenCalled();
    act(() => frames[parentSelected ? 0 : 1]({ timeSincePreviousFrame: 16 }));
    act(() => settle(true));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(parentSelected ? parentEnd : ticketEnd).toHaveBeenCalledWith(
      parentSelected ? 'group' : 'ticket',
    );
    expect(parentSelected ? ticketEnd : parentEnd).not.toHaveBeenCalled();
  },
);

it('lets a child handle immediately take over its pending body reservation and keeps the parent blocked', () => {
  const view = setupNestedBodyGestures();
  const { childBody, childHandle, parentBody } = view;
  act(() =>
    childBody.onTouchesDown({
      handlerTag: childBody.handlerTag,
      changedTouches: [{ absoluteX: 30, absoluteY: 30 }],
    }),
  );
  expect(Keyboard.dismiss).not.toHaveBeenCalled();
  expect(childHandle.activateAfterLongPress).toBe(0);
  act(() =>
    childHandle.onActivate({
      handlerTag: childHandle.handlerTag,
      absoluteX: 30,
      absoluteY: 30,
    }),
  );
  act(() =>
    parentBody.onActivate({
      handlerTag: parentBody.handlerTag,
      absoluteX: 30,
      absoluteY: 30,
    }),
  );
  expect(GestureStateManager.fail).toHaveBeenCalledWith(parentBody.handlerTag);
  expect(GestureStateManager.fail).not.toHaveBeenCalledWith(
    childHandle.handlerTag,
  );
  expect(view.getAllByTestId('rte-block-drag-preview')).toHaveLength(1);
  expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
  act(() =>
    childHandle.onDeactivate({
      handlerTag: childHandle.handlerTag,
      canceled: true,
    }),
  );
  act(() => view.frames[1]({ timeSincePreviousFrame: 16 }));
  act(() => settle(true));
  expect(view.finish).toHaveBeenCalledTimes(1);
});

it.each(['onTouchesUp', 'onTouchesCancel'] as const)(
  'releases an unstarted child reservation on %s so the next root drag can activate',
  release => {
    const view = setupNestedBodyGestures();
    const { childBody, parentBody } = view;
    expect(childBody.onTouchesCancel).toEqual(expect.any(Function));
    act(() =>
      childBody.onTouchesDown({
        handlerTag: childBody.handlerTag,
        changedTouches: [{ absoluteX: 30, absoluteY: 30 }],
      }),
    );
    act(() => childBody[release]({ handlerTag: childBody.handlerTag }));
    expect(Keyboard.dismiss).not.toHaveBeenCalled();
    expect(view.queryByTestId('rte-block-drag-preview')).toBeNull();

    act(() =>
      parentBody.onActivate({
        handlerTag: parentBody.handlerTag,
        absoluteX: 30,
        absoluteY: 30,
      }),
    );
    expect(GestureStateManager.fail).not.toHaveBeenCalled();
    expect(view.getAllByTestId('rte-block-drag-preview')).toHaveLength(1);
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
    act(() =>
      parentBody.onDeactivate({
        handlerTag: parentBody.handlerTag,
        canceled: true,
      }),
    );
    act(() => view.frames[0]({ timeSincePreviousFrame: 16 }));
    act(() => settle(true));
    expect(view.finish).toHaveBeenCalledTimes(1);
  },
);

it('preserves content state when parent selection toggles handle-only dragging', () => {
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function StatefulItem() {
    const [count, setCount] = useState(0);
    useEffect(() => {
      mounted();
      return () => unmounted();
    }, []);
    return (
      <Text testID="stateful-item" onPress={() => setCount(value => value + 1)}>
        {count}
      </Text>
    );
  }
  const data = [{ id: 'ticket' }];
  const host = { contentWidth: 320, widgetRegistry: new WidgetRegistry() };
  const onDrop = jest.fn();
  const renderItem = () => <StatefulItem />;
  const screen = (handleOnly: boolean) => (
    <RteHostProvider value={host}>
      <SortableBlockList
        data={data}
        handleOnly={() => handleOnly}
        onDrop={onDrop}
        renderItem={renderItem}
      />
    </RteHostProvider>
  );
  const view = render(screen(false));
  fireEvent.press(view.getByTestId('stateful-item'));
  const observe = () => ({
    mounts: mounted.mock.calls.length,
    unmounts: unmounted.mock.calls.length,
    count: view.getByTestId('stateful-item').props.children,
  });
  const observations = [observe()];
  view.rerender(screen(true));
  observations.push(observe());
  view.rerender(screen(false));
  observations.push(observe());
  expect(observations).toEqual([
    { mounts: 1, unmounts: 0, count: 1 },
    { mounts: 1, unmounts: 0, count: 1 },
    { mounts: 1, unmounts: 0, count: 1 },
  ]);
});
