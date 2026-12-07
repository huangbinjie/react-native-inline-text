/**
 * Pointer 半区对应的插入位置；目标位置按移除源 block 后的列表计算。
 * @author Bin Huang
 * @date 2026-10-30
 */
export function getBlockDropTarget(
  pointerY: number,
  pageY: number,
  height: number,
  index: number,
  activeIndex: number,
) {
  'worklet';
  const after = pointerY >= pageY + height / 2;
  const boundary = index + (after ? 1 : 0);
  return {
    after,
    index: boundary - (boundary > activeIndex ? 1 : 0),
  };
}

/**
 * Use the pointer after scrolling or leaving the source. Edge projection only
 * assists short drags inside an unscrolled source; it must not offset other blocks.
 * Bounded child lists can supply their logical preview center instead.
 */
export function getBlockDragHitY(
  pointerY: number,
  startPointerY: number,
  sourcePageY: number,
  sourceHeight: number,
  startSourcePageY: number,
  hitY?: number,
) {
  'worklet';
  const delta = pointerY - startPointerY;
  const scrollDelta = startSourcePageY - sourcePageY;
  if (Math.abs(delta + scrollDelta) <= 8) return null;
  if (hitY !== undefined) return hitY;
  if (
    scrollDelta !== 0 ||
    pointerY < sourcePageY ||
    pointerY >= sourcePageY + sourceHeight
  )
    return pointerY;
  return sourcePageY + (delta > 0 ? sourceHeight : 0) + delta;
}

/** A wrapped grid must choose the column as well as the row before inserting. */
export function getGridBlockDropTarget(
  pointerX: number,
  pointerY: number,
  layout: { pageX: number; pageY: number; width: number; height: number },
  index: number,
  activeIndex: number,
) {
  'worklet';
  if (
    pointerX < layout.pageX ||
    pointerX >= layout.pageX + layout.width ||
    pointerY < layout.pageY ||
    pointerY >= layout.pageY + layout.height
  )
    return null;
  return getBlockDropTarget(
    pointerX,
    layout.pageX,
    layout.width,
    index,
    activeIndex,
  );
}
