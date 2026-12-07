/**
 * Child drag bounds preserve centered transforms and keep visible edges inside.
 * @author Bin Huang
 * @date 2026-11-03
 */
import {
  getBoundedBlockDragHitY,
  getBoundedBlockDragPosition,
} from '@rte-test/core/blockDragBounds';

const source = {
  width: 200,
  height: 100,
  bounds: { pageX: 40, pageY: 100, width: 300, height: 400 },
};

it('preserves an unscaled translation already inside the container', () => {
  expect(
    getBoundedBlockDragPosition({
      ...source,
      x: 80,
      y: 190,
      scale: 1,
    }),
  ).toEqual({ x: 80, y: 190 });
});

it('preserves the centered translation when the scaled preview already fits', () => {
  expect(
    getBoundedBlockDragPosition({
      ...source,
      x: 100,
      y: 175,
      scale: 0.5,
    }),
  ).toEqual({ x: 100, y: 175 });
});

it.each([
  { x: -50, y: 175, nextX: -10, nextY: 175 },
  { x: 1000, y: 175, nextX: 190, nextY: 175 },
  { x: 100, y: -50, nextX: 100, nextY: 75 },
  { x: 100, y: 1000, nextX: 100, nextY: 425 },
])('keeps the visible preview inside each edge: %j', position => {
  const scale = 0.5;
  const result = getBoundedBlockDragPosition({ ...source, ...position, scale });
  expect(result).toEqual({
    x: position.nextX,
    y: position.nextY,
  });
  const visibleLeft = result.x + (source.width * (1 - scale)) / 2;
  const visibleTop = result.y + (source.height * (1 - scale)) / 2;
  expect(visibleLeft).toBeGreaterThanOrEqual(source.bounds.pageX);
  expect(visibleTop).toBeGreaterThanOrEqual(source.bounds.pageY);
  expect(visibleLeft + source.width * scale).toBeLessThanOrEqual(
    source.bounds.pageX + source.bounds.width,
  );
  expect(visibleTop + source.height * scale).toBeLessThanOrEqual(
    source.bounds.pageY + source.bounds.height,
  );
});

it('clamps an unscaled full-width ticket', () => {
  expect(
    getBoundedBlockDragPosition({
      ...source,
      bounds: { ...source.bounds, width: source.width },
      x: 1000,
      y: 290,
      scale: 1,
    }),
  ).toEqual({ x: 40, y: 290 });
});

it.each([
  [316, 10, 1, 412],
  [506, 200, 1, 412],
  [412, 10, 0.5, 412],
  [412, 200, 0.5, 412],
  [0, 10, 1, 100],
  [1000, 200, 0.5, 512],
])(
  'bounds the logical center for top/bottom grips and scaled previews (%s, %s, %s)',
  (pointerY, grabOffsetY, scale, expected) => {
    expect(
      getBoundedBlockDragHitY(pointerY, grabOffsetY, 212, scale, {
        pageX: 40,
        pageY: 100,
        width: 300,
        height: 412,
      }),
    ).toBe(expected);
  },
);
