/** Toggle per-item frame measurement only while a sortable drag is active. */
import { useCallback } from 'react';
import { useAnimatedReaction } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { DragState } from './sortableBlockTypes';

export function useSortableMeasuring(
  drag: SharedValue<DragState | null>,
  frame: { setActive(active: boolean): void },
) {
  const setMeasuring = useCallback(
    (active: boolean) => frame.setActive(active),
    [frame],
  );
  useAnimatedReaction(
    () => drag.value !== null,
    (active, previous) => {
      if (active !== previous) scheduleOnRN(setMeasuring, active);
    },
  );
}
