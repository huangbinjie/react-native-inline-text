/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text } from 'react-native';
import type { WidgetMenuContext } from 'react-native-block-editor/editor/core/selection-menu/types';
import {
  GestureDetector,
  GestureStateManager,
} from 'react-native-gesture-handler';

import { SortableBlockList } from '@rte-test/core/SortableBlockList';
import { RteResizeHandles } from '@rte-test/core/selection-menu/RteResizeHandles';
import {
  RteSelectionFrame,
  RteSelectionProvider,
} from '@rte-test/core/selection-menu/RteSelectionFrame';
import { act, render } from '@testing-library/react-native';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: require('react-native').View,
  GestureDetector: ({ children }: React.PropsWithChildren) => children,
  usePanGesture: jest.fn(config => {
    const tag = require('react').useRef(++mockGestureTag);
    return { ...config, handlerTag: tag.current };
  }),
  GestureStateManager: { fail: jest.fn() },
}));
jest.mock('react-native-paper', () => ({
  ...jest.requireActual('react-native-paper'),
  Portal: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('@rte-test/core/selection-menu/WidgetContextMenuOverlay', () => ({
  WidgetContextMenuOverlay: () => null,
}));

const animation = jest.requireMock('react-native-reanimated');
const worklets = jest.requireMock('react-native-worklets');
let mockGestureTag = 0;
const noMenu = () => [];
const data = [{ id: 'upper' }, { id: 'lower' }];
const childData = [{ id: 'child' }];
const context: WidgetMenuContext = {
  blockId: 'frame',
  canRemove: true,
  t: ((key: string) => key) as never,
  getData: () => ({}),
  updateData: () => true,
  remove: () => true,
  closeMenu: () => {},
};

function selectedKey(view: ReturnType<typeof render>) {
  let frame = view.getByTestId('rte-selection-border').parent;
  while (frame && frame.type !== RteSelectionFrame) frame = frame.parent;
  return frame?.props.selectionKey;
}

function Scene({
  nested = false,
  showInner = true,
}: { nested?: boolean; showInner?: boolean } = {}) {
  const [selected, setSelected] = useState<string | null>('lower');
  return (
    <RteSelectionProvider focusedBlockId={selected} onSelectBlock={setSelected}>
      <SortableBlockList
        data={data}
        onDrop={jest.fn()}
        renderItem={({ id }) => (
          <RteSelectionFrame
            ownerId={id}
            selectionKey={id}
            context={context}
            menu={noMenu}
          >
            <Text>{id}</Text>
            {id === 'upper' && !nested && showInner ? (
              <RteSelectionFrame
                ownerId={id}
                selectionKey="ordinary"
                context={context}
                menu={noMenu}
              >
                <Text>Ordinary child</Text>
              </RteSelectionFrame>
            ) : null}
            {id === 'upper' && nested ? (
              <SortableBlockList
                data={childData}
                onDrop={jest.fn()}
                renderItem={() => (
                  <RteSelectionFrame
                    ownerId="upper"
                    selectionKey="upper/child"
                    context={context}
                    menu={noMenu}
                  >
                    <Text>Sortable child</Text>
                  </RteSelectionFrame>
                )}
              />
            ) : null}
          </RteSelectionFrame>
        )}
      />
    </RteSelectionProvider>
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
  animation.useAnimatedReaction = jest.fn();
  animation.useFrameCallback = () => ({ setActive: jest.fn() });
  animation.measure = () => ({ pageX: 0, pageY: 0, width: 320, height: 100 });
  animation.withTiming = (value: number) => value;
  worklets.scheduleOnRN = (
    callback: (...args: unknown[]) => void,
    ...args: unknown[]
  ) => callback(...args);
});
afterEach(() => jest.restoreAllMocks());

it.each([false, true])(
  'selects only the owning drag target (nested=%s) without a consumer selection callback',
  nested => {
    const view = render(<Scene nested={nested} />);
    expect(selectedKey(view)).toBe('lower');
    const gesture =
      view.UNSAFE_getAllByType(GestureDetector)[nested ? 1 : 0].props.gesture;
    act(() =>
      gesture.onActivate({
        handlerTag: gesture.handlerTag,
        absoluteX: 30,
        absoluteY: 30,
      }),
    );
    expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
    expect(selectedKey(view)).toBe(nested ? 'upper/child' : 'upper');
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
  },
);

it('retains the sortable owner when an ordinary descendant unmounts', () => {
  const view = render(<Scene />);
  view.rerender(<Scene showInner={false} />);
  const gesture = view.UNSAFE_getAllByType(GestureDetector)[0].props.gesture;
  act(() =>
    gesture.onActivate({
      handlerTag: gesture.handlerTag,
      absoluteX: 30,
      absoluteY: 30,
    }),
  );
  expect(selectedKey(view)).toBe('upper');
});

it('puts resize handles above the following row and reserves a stationary touch', () => {
  const commit = jest.fn(() => true);
  const view = render(
    <SortableBlockList
      data={data}
      onDrop={jest.fn()}
      renderItem={item =>
        item.id === 'upper' ? (
          <RteResizeHandles
            layout={{ width: 120, height: 100, alignSelf: 'flex-start' }}
            maxWidth={240}
            onCommit={commit}
          />
        ) : (
          <Text>Following row</Text>
        )
      }
    />,
  );
  const detectors = view.UNSAFE_getAllByType(GestureDetector);
  const [body, resize] = detectors.map(detector => detector.props.gesture);
  expect(view.getByTestId('rte-resize-S')).toHaveStyle({
    width: 44,
    height: 44,
  });
  expect(StyleSheet.flatten(detectors[0].parent?.props.style)).toMatchObject({
    zIndex: 1,
  });
  const bodyTouch = {
    handlerTag: body.handlerTag,
    absoluteX: 119,
    absoluteY: 1,
  };
  act(() => body.onTouchesDown({ ...bodyTouch, changedTouches: [bodyTouch] }));
  // A native corner touch can reach the body recognizer before the resize recognizer.
  act(() => body.onActivate(bodyTouch));
  expect(GestureStateManager.fail).toHaveBeenCalledTimes(2);
  expect(Keyboard.dismiss).not.toHaveBeenCalled();
  const contentTouch = { ...bodyTouch, absoluteX: 60, absoluteY: 50 };
  act(() =>
    body.onTouchesDown({ ...contentTouch, changedTouches: [contentTouch] }),
  );
  jest.mocked(GestureStateManager.fail).mockClear();
  const resizeTouch = { handlerTag: resize.handlerTag };

  act(() => resize.onTouchesDown(resizeTouch));
  expect(GestureStateManager.fail).toHaveBeenCalledWith(body.handlerTag);
  jest.mocked(GestureStateManager.fail).mockClear();
  act(() => body.onActivate(contentTouch));
  expect(GestureStateManager.fail).toHaveBeenCalledWith(body.handlerTag);
  expect(Keyboard.dismiss).not.toHaveBeenCalled();

  act(() => resize.onFinalize(resizeTouch));
  expect(commit).not.toHaveBeenCalled();
  act(() => body.onActivate(contentTouch));
  expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
});
