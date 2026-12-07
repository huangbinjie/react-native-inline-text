/** Shared dropline boundary transitions. */
import { moveDropIndicator } from '@rte-test/core/dropIndicator';

jest.mock('react-native-reanimated', () => ({
  withTiming: (value: number) => value,
}));

it('moves one shared indicator between the target top and bottom boundaries', () => {
  const target = { value: null } as Parameters<typeof moveDropIndicator>[0];
  const indicatorY = { value: 0 } as Parameters<typeof moveDropIndicator>[1];
  const indicatorOpacity = { value: 0 } as Parameters<typeof moveDropIndicator>[2];
  const layout = { pageY: 120, height: 40 };
  const bounds = { pageY: 100, height: 200 };

  moveDropIndicator(
    target,
    indicatorY,
    indicatorOpacity,
    { id: 'ticket', index: 0, after: false },
    layout,
    bounds,
  );
  expect(indicatorY.value).toBe(20);
  expect(indicatorOpacity.value).toBe(1);

  moveDropIndicator(
    target,
    indicatorY,
    indicatorOpacity,
    { id: 'ticket', index: 0, after: true },
    layout,
    bounds,
  );
  expect(indicatorY.value).toBe(60);
  expect(target.value).toEqual({
    id: 'ticket',
    index: 0,
    after: true,
    indicatorY: 60,
  });
});
