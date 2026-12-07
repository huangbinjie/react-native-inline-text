/** One animated dropline per sortable scope. */
import React from 'react';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

import { sortableBlockStyles as styles } from './sortableBlockStyles';
import type { GridDropIndicator } from './sortableBlockTypes';

export function SortableDropIndicator({
  indicatorY,
  indicatorOpacity,
  gridIndicator,
}: {
  indicatorY: SharedValue<number>;
  indicatorOpacity: SharedValue<number>;
  gridIndicator?: SharedValue<GridDropIndicator | null>;
}) {
  const style = useAnimatedStyle(() => {
    const rect = gridIndicator?.value;
    return rect
      ? {
          opacity: indicatorOpacity.value,
          left: 0,
          right: undefined,
          top: 0,
          width: 2,
          height: rect.height,
          transform: [{ translateX: rect.x - 1 }, { translateY: rect.y }],
        }
      : {
          opacity: indicatorOpacity.value,
          right: 0,
          top: -1,
          width: undefined,
          height: 2,
          transform: [{ translateY: indicatorY.value }],
        };
  });
  return (
    <Animated.View
      pointerEvents="none"
      testID="rte-drop-indicator"
      style={[styles.dropLine, style]}
    />
  );
}
