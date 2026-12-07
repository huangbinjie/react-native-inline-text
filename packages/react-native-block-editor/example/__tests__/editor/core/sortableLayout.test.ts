/** Layout-cache hit and fallback measurement contract. */
import { resolveSortableLayout } from '@rte-test/core/sortableLayout';

it('measures the list once per frame and reuses cached item geometry', () => {
  const listRef = {} as never;
  const sourceRef = {} as never;
  const measure = jest.fn((ref: unknown) =>
    ref === listRef
      ? { x: 0, y: 0, pageX: 10, pageY: 100, width: 320, height: 400 }
      : { x: 0, y: 20, pageX: 10, pageY: 120, width: 320, height: 30 },
  );

  const first = resolveSortableLayout({
    itemId: 'target',
    sourceId: 'source',
    itemLayout: { y: 20, height: 30 },
    listLayout: null,
    itemRef: sourceRef,
    listRef,
    timestamp: 1,
    measureLayout: measure,
  });
  expect(first.layout).toEqual({
    pageX: 10,
    pageY: 120,
    width: 320,
    height: 30,
  });
  expect(measure).toHaveBeenCalledTimes(1);

  const second = resolveSortableLayout({
    itemId: 'target-2',
    sourceId: 'source',
    itemLayout: { y: 80, height: 40 },
    listLayout: first.listLayout,
    itemRef: sourceRef,
    listRef,
    timestamp: 1,
    measureLayout: measure,
  });
  expect(second.layout?.pageY).toBe(180);
  expect(measure).toHaveBeenCalledTimes(1);

  for (let index = 0; index < 50; index += 1) {
    resolveSortableLayout({
      itemId: `target-${index}`,
      sourceId: 'source',
      itemLayout: { y: index * 40, height: 40 },
      listLayout: second.listLayout,
      itemRef: sourceRef,
      listRef,
      timestamp: 1,
      measureLayout: measure,
    });
  }
  expect(measure).toHaveBeenCalledTimes(1);

  resolveSortableLayout({
    itemId: 'source',
    sourceId: 'source',
    itemLayout: { y: 20, height: 30 },
    listLayout: second.listLayout,
    itemRef: sourceRef,
    listRef,
    timestamp: 1,
    measureLayout: measure,
  });
  expect(measure).toHaveBeenCalledTimes(2);
});

it('preserves each grid card column and width in the shared list measurement cache', () => {
  const measure = jest.fn(() => ({
    x: 0,
    y: 0,
    pageX: 10,
    pageY: 100,
    width: 320,
    height: 400,
  }));
  const result = resolveSortableLayout({
    itemId: 'right-card',
    sourceId: 'left-card',
    itemLayout: { x: 166, y: 220, width: 154, height: 180 },
    listLayout: null,
    itemRef: {} as never,
    listRef: {} as never,
    timestamp: 1,
    measureLayout: measure,
  });
  expect(result.layout).toEqual({
    pageX: 176,
    pageY: 320,
    width: 154,
    height: 180,
  });
  expect(measure).toHaveBeenCalledTimes(1);
});
