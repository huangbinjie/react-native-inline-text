/**
 * @author zhengzhu
 * @date 2026-11-03
 * @description Window-coordinate rectangle intersection for event-driven visibility.
 */
export interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const isMeasurableRect = (rect: ViewportRect): boolean =>
  [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
  rect.width > 0 &&
  rect.height > 0;

/** Ratio is visible area / target area, clipped by the window AND every ancestor. */
export const getViewportIntersectionRatio = (
  target: ViewportRect,
  boundaries: readonly ViewportRect[],
): number => {
  if (!isMeasurableRect(target) || boundaries.some(r => !isMeasurableRect(r))) {
    return 0;
  }
  let left = target.x;
  let top = target.y;
  let right = target.x + target.width;
  let bottom = target.y + target.height;
  for (const boundary of boundaries) {
    left = Math.max(left, boundary.x);
    top = Math.max(top, boundary.y);
    right = Math.min(right, boundary.x + boundary.width);
    bottom = Math.min(bottom, boundary.y + boundary.height);
  }
  const visibleArea = Math.max(0, right - left) * Math.max(0, bottom - top);
  return visibleArea / (target.width * target.height);
};

export const measureViewportRect = (
  view: {
    measureInWindow: (
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => void;
  },
  onMeasured: (rect: ViewportRect) => void,
): void => {
  view.measureInWindow((x, y, width, height) => {
    onMeasured({ x, y, width, height });
  });
};
