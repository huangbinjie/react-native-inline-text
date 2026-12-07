/** Scroll host state shared by sortable lists and nested sortable scopes. */
import { type RefObject, useCallback } from 'react';
import type { ScrollViewInstance } from 'react-native';
import type { AnimatedRef } from 'react-native-reanimated';
import { useAnimatedRef, useSharedValue } from 'react-native-reanimated';

import type { ScrollablePopoverRef } from '../hooks/useScrollPopoverIntoView';

/* eslint-disable react-hooks/immutability -- SharedValue is intentionally updated for the drag worklet. */

export function useSortableListScroll(
  scrollRef?: RefObject<ScrollablePopoverRef | null>,
  scrollOffsetRef?: RefObject<number>,
) {
  const scrollViewRef = useAnimatedRef<ScrollViewInstance>();
  const scrollY = useSharedValue(0);
  const prepareScroll = useCallback(() => {
    if (scrollRef?.current)
      scrollViewRef(scrollRef.current as ScrollViewInstance);
    scrollY.value = scrollOffsetRef?.current ?? 0;
  }, [scrollRef, scrollViewRef, scrollY, scrollOffsetRef]);
  return { scrollViewRef, scrollY, prepareScroll } as {
    scrollViewRef: AnimatedRef<ScrollViewInstance>;
    scrollY: typeof scrollY;
    prepareScroll: () => void;
  };
}
