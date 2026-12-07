import type { EditorBlock, EditorBlockLayout } from '../types';

export function getNearestTextBlockIdInGap(
  blocks: readonly EditorBlock<unknown>[],
  blockLayouts: Readonly<Record<string, EditorBlockLayout>>,
  locationY: number,
): string | null {
  let previousTextBlock: { bottom: number; id: string } | null = null;

  for (const block of blocks) {
    const layout = blockLayouts[block.id];
    if (block.widgetKey !== 'text' || !layout) {
      previousTextBlock = null;
      continue;
    }

    const top = layout.y;
    const bottom = top + layout.height;

    if (locationY >= top && locationY <= bottom) {
      return null;
    }

    if (
      previousTextBlock &&
      locationY >= previousTextBlock.bottom &&
      locationY <= top
    ) {
      const distanceToPrevious = locationY - previousTextBlock.bottom;
      const distanceToNext = top - locationY;
      return distanceToPrevious <= distanceToNext
        ? previousTextBlock.id
        : block.id;
    }

    previousTextBlock = { bottom, id: block.id };
  }

  return null;
}
