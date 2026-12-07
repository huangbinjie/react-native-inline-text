import type Animated from 'react-native-reanimated';
import type { AnimatedRef } from 'react-native-reanimated';
import { measure } from 'react-native-reanimated';

import type {
  SortableItemLayout,
  SortableListLayout,
} from './sortableBlockTypes';

export function resolveSortableLayout({
  itemId,
  sourceId,
  itemLayout,
  listLayout,
  itemRef,
  listRef,
  timestamp,
  measureLayout,
}: {
  itemId: string;
  sourceId: string;
  itemLayout: SortableItemLayout | null;
  listLayout: SortableListLayout | null;
  itemRef: AnimatedRef<Animated.View>;
  listRef: AnimatedRef<Animated.View>;
  timestamp: number;
  measureLayout: typeof measure;
}) {
  'worklet';
  let nextListLayout = listLayout;
  if (!nextListLayout || nextListLayout.timestamp !== timestamp) {
    const measured = measureLayout(listRef);
    if (measured)
      nextListLayout = { ...measured, timestamp } as SortableListLayout;
  }
  const layout =
    itemId === sourceId || !itemLayout || !nextListLayout
      ? measureLayout(itemRef)
      : {
          pageX: nextListLayout.pageX + (itemLayout.x ?? 0),
          pageY: nextListLayout.pageY + itemLayout.y,
          width: itemLayout.width ?? nextListLayout.width,
          height: itemLayout.height,
        };
  return { layout, listLayout: nextListLayout };
}
