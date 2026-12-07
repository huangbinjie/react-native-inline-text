/** Animated drop-boundary state shared by one sortable list. */
import type { SharedValue } from 'react-native-reanimated';
import { withTiming } from 'react-native-reanimated';

import type { DropTarget } from './sortableBlockTypes';

export const DROP_INDICATOR_MOVE_DURATION = 120;
export type MeasuredLayout = { pageY: number; height: number };

export function moveDropIndicator(
  target: SharedValue<DropTarget | null>,
  indicatorY: SharedValue<number>,
  indicatorOpacity: SharedValue<number>,
  next: Omit<DropTarget, 'indicatorY'>,
  layout: MeasuredLayout,
  bounds: MeasuredLayout | null,
) {
  'worklet';
  const nextY = bounds
    ? layout.pageY - bounds.pageY + (next.after ? layout.height : 0)
    : 0;
  const current = target.value;
  const changed =
    current?.id !== next.id ||
    current.after !== next.after ||
    current.index !== next.index;
  target.value = { ...next, indicatorY: nextY };
  if (!changed || !bounds) return;
  indicatorY.value = withTiming(nextY, {
    duration: DROP_INDICATOR_MOVE_DURATION,
  });
  indicatorOpacity.value = withTiming(1, { duration: 80 });
}
