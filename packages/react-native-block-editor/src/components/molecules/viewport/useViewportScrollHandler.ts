/**
 * @author zhengzhu
 * @date 2026-11-03
 * @description Compose viewport notifications with public Reanimated scroll handlers.
 */
import { useCallback } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import {
  useAnimatedScrollHandler,
  useComposedEventHandler,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type AnimatedScrollHandler = ReturnType<typeof useAnimatedScrollHandler>;
type JSScrollHandler = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

/**
 * Processed Reanimated handlers remain native worklets (never call them as JS
 * functions). Plain callbacks receive the native scroll payload on the RN thread.
 */
export const useViewportScrollHandler = (
  notifyScroll: () => void,
  caller: unknown,
  pullHandler: AnimatedScrollHandler | null,
): AnimatedScrollHandler => {
  const dispatchOnRN = useCallback(
    (nativeEvent: NativeScrollEvent) => {
      notifyScroll();
      if (typeof caller === 'function') {
        // Worklet scroll events are unwrapped; restore RN's nativeEvent envelope.
        (caller as JSScrollHandler)({
          nativeEvent,
        } as NativeSyntheticEvent<NativeScrollEvent>);
      }
    },
    [notifyScroll, caller],
  );
  const observer = useAnimatedScrollHandler({
    onScroll: event => {
      scheduleOnRN(dispatchOnRN, event);
    },
  });
  // Processed handlers are objects at runtime, despite their callable public TS type.
  const callerWorklet =
    caller != null && typeof caller === 'object'
      ? (caller as AnimatedScrollHandler)
      : null;
  return useComposedEventHandler([pullHandler, callerWorklet, observer]);
};
