import { useMemoizedFn } from 'ahooks';

import type {
  SortableBlockListProps,
  SortableDropPlacement,
} from './sortableBlockTypes';

export function useSortableListDrop<T extends { id: string }>(
  data: T[],
  onDrop: SortableBlockListProps<T>['onDrop'],
) {
  // Runs on JS after the gesture finishes. Keep the worklet's callback stable
  // while using the latest list order and drop handler.
  return useMemoizedFn(
    (id: string, index: number, target?: SortableDropPlacement) => {
      const source = data.findIndex(item => item.id === id);
      if (source < 0) return;
      if (target) onDrop(id, index - source, target);
      else if (source !== index) onDrop(id, index - source);
    },
  );
}
