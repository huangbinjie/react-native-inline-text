/**
 * Keep a child block's drag preview and pointer within its owning list.
 * @author Bin Huang
 * @date 2026-11-03
 */
export interface BlockDragBounds {
  pageX: number;
  pageY: number;
  width: number;
  height: number;
}

/** The source fits inside bounds; scale is the preview's current scale (0–1). */
export function getBoundedBlockDragPosition({
  x,
  y,
  width,
  height,
  scale,
  bounds,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  bounds: BlockDragBounds;
}) {
  'worklet';
  const previewWidth = width * scale;
  const previewHeight = height * scale;
  const originX = (width - previewWidth) / 2;
  const originY = (height - previewHeight) / 2;
  return {
    x:
      Math.min(
        bounds.pageX + bounds.width - previewWidth,
        Math.max(bounds.pageX, x + originX),
      ) - originX,
    y:
      Math.min(
        bounds.pageY + bounds.height - previewHeight,
        Math.max(bounds.pageY, y + originY),
      ) - originY,
  };
}

/** Hit testing follows the unclamped center, even when a padded preview hits an edge. */
export function getBoundedBlockDragHitY(
  pointerY: number,
  grabOffsetY: number,
  height: number,
  scale: number,
  bounds: BlockDragBounds,
) {
  'worklet';
  const hitY = scale === 1 ? pointerY - grabOffsetY + height / 2 : pointerY;
  return Math.min(bounds.pageY + bounds.height, Math.max(bounds.pageY, hitY));
}
