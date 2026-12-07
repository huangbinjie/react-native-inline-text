/**
 * 屏幕落点与移除源 block 后插入位置的契约回归。
 * @author Bin Huang
 * @date 2026-10-30
 */
import {
  getBoundedBlockDragHitY,
  getBoundedBlockDragPosition,
} from '@rte-test/core/blockDragBounds';
import {
  getBlockDragHitY,
  getBlockDropTarget,
  getGridBlockDropTarget,
} from '@rte-test/core/blockDropTarget';

describe('block pointer drop target', () => {
  it('uses the pointer half of the measured block, including midpoint', () => {
    expect(getBlockDropTarget(419, 400, 40, 2, 0)).toEqual({
      after: false,
      index: 1,
    });
    expect(getBlockDropTarget(420, 400, 40, 2, 0)).toEqual({
      after: true,
      index: 2,
    });
  });
  it('moves upward to either side without shifting the insertion index', () => {
    expect(getBlockDropTarget(101, 100, 100, 1, 3).index).toBe(1);
    expect(getBlockDropTarget(180, 100, 100, 1, 3).index).toBe(2);
  });
  it('does not reorder either half of the source or an adjacent equivalent boundary', () => {
    expect(getBlockDropTarget(101, 100, 100, 1, 1).index).toBe(1);
    expect(getBlockDropTarget(180, 100, 100, 1, 1).index).toBe(1);
    expect(getBlockDropTarget(201, 200, 100, 2, 1).index).toBe(1);
    expect(getBlockDropTarget(99, 0, 100, 0, 1).index).toBe(1);
  });
  it('uses current measured screen coordinates after scrolling and reordering', () => {
    expect(getBlockDropTarget(110, 100, 80, 3, 0).index).toBe(2);
    expect(getBlockDropTarget(110, 40, 80, 3, 0).index).toBe(3);
    expect(getBlockDropTarget(110, 100, 80, 0, 3).index).toBe(0);
  });
  it('handles insertion before the first and after the last block', () => {
    expect(getBlockDropTarget(-20, 100, 80, 0, 3).index).toBe(0);
    expect(getBlockDropTarget(900, 400, 80, 3, 0).index).toBe(3);
  });
});

describe('source edge drag projection', () => {
  it('ignores jitter and resets to no-op when returning to the press point', () => {
    for (const delta of [-8, 0, 8])
      expect(getBlockDragHitY(300 + delta, 300, 100, 400, 100)).toBeNull();
    expect(getBlockDragHitY(340, 300, 100, 400, 100)).toBe(540);
    expect(getBlockDragHitY(300, 300, 100, 400, 100)).toBeNull();
  });
  it('projects a short downward move from the large group bottom regardless of grab depth', () => {
    expect(getBlockDragHitY(129, 120, 100, 400, 100)).toBe(509);
    expect(getBlockDragHitY(489, 480, 100, 400, 100)).toBe(509);
  });
  it('projects a short upward move from the large group top regardless of grab depth', () => {
    expect(getBlockDragHitY(111, 120, 100, 400, 100)).toBe(91);
    expect(getBlockDragHitY(471, 480, 100, 400, 100)).toBe(91);
  });
  it('uses the pointer after scrolling instead of carrying the source edge offset', () => {
    expect(getBlockDragHitY(129, 120, 50, 400, 100)).toBe(129);
  });
  it('uses the pointer once it leaves the source, even before scrolling', () => {
    expect(getBlockDragHitY(530, 120, 100, 400, 100)).toBe(530);
    expect(getBlockDragHitY(90, 480, 100, 400, 100)).toBe(90);
  });
});

describe('drag sorting during viewport scroll', () => {
  it('keeps its screen-space hit while scrolling targets into the viewport', () => {
    const hitY = getBlockDragHitY(529, 520, -200, 600, 600)!;
    expect(hitY).toBe(529);
    expect(getBlockDropTarget(hitY, 510, 50, 4, 2).index).toBe(3);
    expect(getBlockDropTarget(hitY, 480, 50, 4, 2).index).toBe(4);
  });
  it('inserts a tall image between consecutive rules after scrolling down', () => {
    const hitY = getBlockDragHitY(530, 400, -500, 1000, 100)!;
    expect(hitY).toBe(530);
    const target = getBlockDropTarget(hitY, 500, 32, 1, 0);
    expect(target).toEqual({ after: true, index: 1 });
    expect(getBlockDropTarget(534, 532, 32, 2, 0)).toEqual({
      after: false,
      index: target.index,
    });
    const blocks = ['sourceImage', 'firstRule', 'secondRule', 'nextImage'];
    const [source] = blocks.splice(0, 1);
    blocks.splice(target.index, 0, source);
    expect(blocks).toEqual([
      'firstRule',
      'sourceImage',
      'secondRule',
      'nextImage',
    ]);
  });
  it('does not reset the target when scrolling leaves the finger at its press Y', () => {
    expect(getBlockDragHitY(400, 400, -500, 1000, 100)).toBe(400);
    expect(getBlockDragHitY(200, 250, 500, 300, 200)).toBe(200);
  });
  it('still treats a return to the original content position as a no-op', () => {
    expect(getBlockDragHitY(400, 300, 200, 400, 100)).toBeNull();
  });
  it('sorts vertically with no horizontal component in its target contract', () => {
    const hitY = getBlockDragHitY(411, 420, 400, 150, 400)!;
    expect(getBlockDropTarget(hitY, 350, 50, 1, 3).index).toBe(2);
  });
});

describe('bounded item drag sorting', () => {
  const bounds = { pageX: 40, pageY: 100, width: 300, height: 412 };

  it('keeps the hit and destination moving downward across the source bottom', () => {
    const hits = [211, 311, 312, 411, 412].map(pointerY =>
      getBlockDragHitY(
        pointerY,
        110,
        100,
        212,
        100,
        getBoundedBlockDragHitY(pointerY, 10, 212, 1, bounds),
      ),
    );
    expect(hits).toEqual([307, 407, 408, 507, 508]);
    expect(
      hits.map(hitY => getBlockDropTarget(hitY!, 312, 200, 8, 7).index),
    ).toEqual([7, 7, 7, 8, 8]);
  });

  it('reaches the final slot when the source includes a gap that the last item omits', () => {
    // Source = 200px card + 12px gap; last card starts at 312 and ends at 512.
    const preview = getBoundedBlockDragPosition({
      x: 40,
      y: 306,
      width: 300,
      height: 212,
      scale: 1,
      bounds,
    });
    expect(preview.y + 212 / 2).toBe(406);
    const hitY = getBlockDragHitY(
      316,
      110,
      100,
      212,
      100,
      getBoundedBlockDragHitY(316, 10, 212, 1, bounds),
    );
    expect(hitY).toBe(412);
    expect(getBlockDropTarget(hitY!, 312, 200, 8, 7)).toEqual({
      after: true,
      index: 8,
    });
  });

  it('reaches the final slot with spacing outside the measured ticket bounds', () => {
    const preview = getBoundedBlockDragPosition({
      x: 40,
      y: 1000,
      width: 300,
      height: 200,
      scale: 1,
      bounds,
    });
    expect(preview.y + 200).toBe(512);
    const hitY = getBlockDragHitY(
      322,
      110,
      100,
      200,
      100,
      getBoundedBlockDragHitY(322, 10, 200, 1, bounds),
    );
    expect(hitY).toBe(412);
    expect(getBlockDropTarget(hitY!, 312, 200, 8, 7)).toEqual({
      after: true,
      index: 8,
    });
  });

  it('still filters pointer jitter and returns to a no-op at the original content position', () => {
    expect(getBlockDragHitY(118, 110, 100, 212, 100, 214)).toBeNull();
    expect(getBlockDragHitY(110, 110, 50, 212, 100, 206)).toBe(206);
    expect(getBlockDragHitY(210, 110, 200, 212, 100, 306)).toBeNull();
  });
});

describe('wrapped grid drop targets', () => {
  const layout = { pageX: 176, pageY: 200, width: 144, height: 180 };
  it('chooses the correct column with no vertical pointer movement', () => {
    expect(getGridBlockDropTarget(180, 240, layout, 1, 0)).toEqual({
      after: false,
      index: 0,
    });
    expect(getGridBlockDropTarget(300, 240, layout, 1, 0)).toEqual({
      after: true,
      index: 1,
    });
    expect(getGridBlockDropTarget(100, 240, layout, 1, 0)).toBeNull();
  });
  it('requires the pointer to be inside the measured row after scrolling', () => {
    expect(getGridBlockDropTarget(300, 199, layout, 1, 0)).toBeNull();
    expect(getGridBlockDropTarget(300, 380, layout, 1, 0)).toBeNull();
    expect(
      getGridBlockDropTarget(300, 199, { ...layout, pageY: 100 }, 1, 0)?.index,
    ).toBe(1);
  });
});
