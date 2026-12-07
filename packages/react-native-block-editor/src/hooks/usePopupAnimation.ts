import { useBoolean } from 'ahooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ViewStyle } from 'react-native';
import {
  type AnimatedStyle,
  Easing,
  type EasingFunction,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface UsePopupAnimationOptions {
  /** true = popup appears above anchor (slides down into position) */
  showAbove?: boolean;
  /** Duration in ms for the enter animation. Default: 200 */
  durationIn?: number;
  /** Duration in ms for the exit animation. Default: 150 */
  durationOut?: number;
  /** Slide distance in px. Default: 8 */
  slideDistance?: number;
  /** Easing for enter animation. Reanimated's default is used when omitted. */
  easingIn?: EasingFunction;
  /** Easing for exit animation. Reanimated's default is used when omitted. */
  easingOut?: EasingFunction;
}

const DEFAULT_DURATION_IN = 200;
const DEFAULT_DURATION_OUT = 150;
const DEFAULT_SLIDE_DISTANCE = 8;
const DEFAULT_EASING = Easing.inOut(Easing.ease);

export function usePopupAnimation({
  showAbove = false,
  durationIn = DEFAULT_DURATION_IN,
  durationOut = DEFAULT_DURATION_OUT,
  slideDistance = DEFAULT_SLIDE_DISTANCE,
  easingIn,
  easingOut,
}: UsePopupAnimationOptions = {}) {
  const mountedRef = useRef(true);
  const [
    renderVisible,
    { setTrue: setRenderVisible, setFalse: setRenderVisibleFalse },
  ] = useBoolean(false);
  const progress = useSharedValue(0);
  const [contentReady, { set: setContentReady }] = useBoolean(false);
  const [enterCycle, setEnterCycle] = useState(0);
  const openRequestedRef = useRef(false);
  const animationCycleRef = useRef(0);
  const exitCallbackRef = useRef<(() => void) | undefined>(undefined);

  // 进场动画参数快照：消费方（如 Snackbar）可能在每次渲染内联创建
  // `Easing.out(...)` 等新引用。参数变化不应重放进场，只在真正发起进场
  // （renderVisible / enterCycle 变化）时读取最新值。
  const enterParamsRef = useRef({ durationIn, easingIn });
  useEffect(() => {
    enterParamsRef.current = { durationIn, easingIn };
  }, [durationIn, easingIn]);

  const handleEnterFinished = useCallback(
    (cycle: number) => {
      if (
        mountedRef.current &&
        openRequestedRef.current &&
        cycle === animationCycleRef.current
      ) {
        setContentReady(true);
      }
    },
    [setContentReady],
  );

  const handleExitFinished = useCallback(
    (cycle: number) => {
      if (
        !mountedRef.current ||
        cycle !== animationCycleRef.current ||
        openRequestedRef.current
      ) {
        return;
      }

      setContentReady(false);
      setRenderVisibleFalse();
      const onComplete = exitCallbackRef.current;
      exitCallbackRef.current = undefined;
      onComplete?.();
    },
    [setContentReady, setRenderVisibleFalse],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelAnimation(progress);
      exitCallbackRef.current = undefined;
    };
  }, [progress]);

  useEffect(() => {
    if (!renderVisible || !openRequestedRef.current) {
      return;
    }

    const cycle = animationCycleRef.current;
    const { durationIn: latestDurationIn, easingIn } = enterParamsRef.current;
    const latestEasingIn = easingIn ?? DEFAULT_EASING;

    cancelAnimation(progress);
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value is the UI-thread animation state.
    progress.value = 0;
    progress.value = withTiming(
      1,
      {
        duration: latestDurationIn,
        easing: latestEasingIn,
      },
      finished => {
        'worklet';
        if (finished) {
          scheduleOnRN(handleEnterFinished, cycle);
        }
      },
    );

    return () => cancelAnimation(progress);
  }, [enterCycle, handleEnterFinished, progress, renderVisible]);

  const animateIn = useCallback(() => {
    if (openRequestedRef.current) return;

    openRequestedRef.current = true;
    animationCycleRef.current += 1;
    exitCallbackRef.current = undefined;
    cancelAnimation(progress);
    setContentReady(false);
    setRenderVisible();
    // Reopening during exit keeps the popup mounted, but must run a new enter.
    setEnterCycle(cycle => cycle + 1);
  }, [progress, setContentReady, setRenderVisible]);

  const animateOut = useCallback(
    (onComplete?: () => void) => {
      openRequestedRef.current = false;
      const cycle = ++animationCycleRef.current;
      exitCallbackRef.current = onComplete;
      cancelAnimation(progress);
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value is the UI-thread animation state.
      progress.value = withTiming(
        0,
        {
          duration: durationOut,
          easing: easingOut ?? DEFAULT_EASING,
        },
        finished => {
          'worklet';
          if (finished) {
            scheduleOnRN(handleExitFinished, cycle);
          }
        },
      );
    },
    [durationOut, easingOut, handleExitFinished, progress],
  );

  const animatedStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: progress.value,
    transform: [
      {
        translateY:
          (showAbove ? slideDistance : -slideDistance) * (1 - progress.value),
      },
    ],
  }));

  return {
    renderVisible,
    /** True only after the current enter animation reports finished. */
    contentReady,
    animatedStyle: animatedStyle as AnimatedStyle<ViewStyle>,
    animateIn,
    animateOut,
  };
}

export type PopupAnimationStyle = AnimatedStyle<ViewStyle>;
