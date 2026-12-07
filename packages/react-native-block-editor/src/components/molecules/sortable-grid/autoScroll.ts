import type { AutoScrollDirection } from './types';

export function getDragScrollDelta(
  startScrollY: number,
  currentScrollY: number,
  usesExternalScroll: boolean,
) {
  'worklet';
  return usesExternalScroll
    ? currentScrollY - startScrollY
    : startScrollY - currentScrollY;
}

export function getVerticalAutoScrollDirection(
  pointerY: number,
  viewportTop: number,
  viewportHeight: number,
  threshold: number,
): AutoScrollDirection {
  'worklet';
  if (pointerY < viewportTop + threshold) {
    return 'up';
  }
  if (pointerY > viewportTop + viewportHeight - threshold) {
    return 'down';
  }
  return 'none';
}
