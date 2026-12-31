/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import { WIDGET_RESIZE_DIRECTION } from 'react-native-block-editor/editor/core/selection-menu/types';

import { RteResizeHandles } from '@rte-test/core/selection-menu/RteResizeHandles';
import { render, screen } from '@testing-library/react-native';

afterEach(() => jest.restoreAllMocks());

it('commits only on release, scales corners and ignores canceled drags', () => {
  type Config = {
    onUpdate?: (event: { translationX: number; translationY: number }) => void;
    onDeactivate?: (event: { canceled: boolean }) => void;
  };
  const pan = jest.spyOn(
    jest.requireMock('react-native-gesture-handler'),
    'usePanGesture',
  ) as jest.SpyInstance<unknown, [Config]>;
  jest
    .spyOn(jest.requireMock('react-native-worklets'), 'scheduleOnRN')
    .mockImplementation((fn, ...args) =>
      (fn as (...values: unknown[]) => void)(...args),
    );
  const commit = jest.fn(() => false);
  const view = render(
    <RteResizeHandles
      layout={{ width: 120, height: 80, alignSelf: 'flex-start' }}
      maxWidth={240}
      siblingWidth={120}
      onCommit={commit}
    />,
  );
  expect(screen.getAllByTestId(/^rte-resize-/)).toHaveLength(8);
  const configs = pan.mock.calls.map(([config]) => config);
  const northwest = configs[0]!;
  const north = configs[1]!;
  const east = configs[4]!;
  east.onUpdate?.({ translationX: 60, translationY: 35 } as never);
  expect(commit).not.toHaveBeenCalled();
  east.onDeactivate?.({ canceled: false } as never);
  expect(commit).toHaveBeenLastCalledWith({ width: 180, height: 80 });

  northwest.onUpdate?.({ translationX: -60, translationY: 10 } as never);
  northwest.onDeactivate?.({ canceled: false } as never);
  expect(commit).toHaveBeenLastCalledWith({ width: 180, height: 120 });

  north.onUpdate?.({ translationX: -50, translationY: -20 } as never);
  north.onDeactivate?.({ canceled: true } as never);
  expect(commit).toHaveBeenCalledTimes(2);

  north.onUpdate?.({ translationX: -50, translationY: -20 } as never);
  north.onDeactivate?.({ canceled: false } as never);
  expect(commit).toHaveBeenLastCalledWith({ width: 120, height: 100 });

  view.rerender(
    <RteResizeHandles
      layout={{ width: 120, height: 80, alignSelf: 'center', minWidth: 60,
        handleDirection: WIDGET_RESIZE_DIRECTION.HORIZONTAL }}
      maxWidth={240}
      minWidth={20}
      onCommit={commit}
    />,
  );
  expect(screen.getAllByTestId(/^rte-resize-/)).toHaveLength(2);
  const [right] = pan.mock.calls.at(-1)!;
  right.onUpdate?.({ translationX: -100, translationY: 50 });
  right.onDeactivate?.({ canceled: false });
  expect(commit).toHaveBeenLastCalledWith({ width: 60, height: 80 });

  view.rerender(
    <RteResizeHandles
      layout={{ width: 120, height: 80, alignSelf: 'center',
        handleDirection: WIDGET_RESIZE_DIRECTION.BOTH }}
      direction={WIDGET_RESIZE_DIRECTION.HORIZONTAL}
      minHeight={60}
      maxWidth={240}
      onCommit={commit}
    />,
  );
  expect(screen.getAllByTestId(/^rte-resize-/)).toHaveLength(8);
  const [corner] = pan.mock.calls.at(-1)!;
  corner.onUpdate?.({ translationX: -100, translationY: 0 });
  corner.onDeactivate?.({ canceled: false });
  expect(commit).toHaveBeenLastCalledWith({ width: 90, height: 60 });

  // Switching to Full container keeps the lower-right handle available for shrinking.
  commit.mockClear();
  view.rerender(
    <RteResizeHandles
      layout={{ width: 240, height: 160, alignSelf: 'flex-start' }}
      maxWidth={240}
      onCommit={commit}
    />,
  );
  const [southeast] = pan.mock.calls.at(-1)!;
  southeast.onUpdate?.({ translationX: 30, translationY: 20 } as never);
  southeast.onDeactivate?.({ canceled: false } as never);
  expect(commit).not.toHaveBeenCalled();
  southeast.onUpdate?.({ translationX: -30, translationY: -20 } as never);
  southeast.onDeactivate?.({ canceled: false } as never);
  expect(commit).toHaveBeenCalledWith({ width: 210, height: 140 });
});

it.each([
  [WIDGET_RESIZE_DIRECTION.HORIZONTAL, ['W', 'E']],
  [WIDGET_RESIZE_DIRECTION.VERTICAL, ['N', 'S']],
] as const)(
  'mounts only the two permitted handles for %s resize',
  (direction, names) => {
    render(
      <RteResizeHandles
        direction={direction}
        layout={{ width: 120, height: 80, alignSelf: 'flex-start' }}
        maxWidth={240}
        onCommit={jest.fn()}
      />,
    );
    expect(
      screen.getAllByTestId(/^rte-resize-/).map(handle => handle.props.testID),
    ).toEqual(names.map(name => `rte-resize-${name}`));
  },
);
