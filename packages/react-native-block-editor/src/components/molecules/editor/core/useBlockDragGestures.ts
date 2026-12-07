/**
 * Native body/handle ownership and focused-input exclusion for block dragging.
 * @author Bin Huang
 * @date 2026-11-03
 */
import { useCallback, useMemo } from 'react';
import {
  GestureStateManager,
  type PanGestureConfig,
  type useNativeGesture,
  usePanGesture,
} from 'react-native-gesture-handler';
import type Animated from 'react-native-reanimated';
import {
  type AnimatedRef,
  type SharedValue,
  measure,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { logDebug } from "../../../../utils/system/logger";

import { EDITOR_TEXT_SELECTION_TOUCH_PADDING } from '../constants';
import type { BlockControlBounds, DragState } from './sortableBlockTypes';

/* eslint-disable react-hooks/immutability -- Reanimated worklet SharedValue writes. */
export function useBlockDragGestures({
  config,
  handleOnly,
  drag,
  dragOwner,
  parentBodies,
  viewportGesture,
  focusedInput,
  raisedControls,
  nested,
}: {
  config: PanGestureConfig;
  handleOnly: boolean;
  drag: SharedValue<DragState | null>;
  dragOwner: SharedValue<number | null>;
  parentBodies?: ReturnType<typeof usePanGesture>[];
  viewportGesture?: ReturnType<typeof useNativeGesture>;
  focusedInput: { ref: AnimatedRef<Animated.View> } | null;
  raisedControls: BlockControlBounds | null;
  nested: boolean;
}) {
  const startsOnControl = useSharedValue(false);
  const activateDrag = config.onActivate;
  const releaseReservation = useCallback<
    NonNullable<PanGestureConfig['onTouchesUp']>
  >(
    event => {
      'worklet';
      if (!drag.value && dragOwner.value === event.handlerTag)
        dragOwner.value = null;
    },
    [drag, dragOwner],
  );
  const bodyConfig = useMemo<PanGestureConfig>(
    () =>
      ({
        ...config,
        enabled: config.enabled && !handleOnly,
        onTouchesDown: event => {
          'worklet';
          const touch = event.changedTouches[0];
          const controlFrame = raisedControls
            ? measure(raisedControls.ref)
            : null;
          startsOnControl.value = Boolean(
            controlFrame &&
            raisedControls?.areas.some(area => {
              const x = touch.absoluteX - controlFrame.pageX;
              const y = touch.absoluteY - controlFrame.pageY;
              return (
                x >= area.left &&
                x <= area.left + area.width &&
                y >= area.top &&
                y <= area.top + area.height
              );
            }),
          );
          if (startsOnControl.value) {
            if (__DEV__)
              scheduleOnRN(
                logDebug,
                'RTE resize',
                'Body sort blocked on touch down',
              );
            GestureStateManager.fail(event.handlerTag);
            return;
          }
          const input = focusedInput ? measure(focusedInput.ref) : null;
          const padding = EDITOR_TEXT_SELECTION_TOUCH_PADDING;
          if (
            input &&
            touch.absoluteX >= input.pageX - padding &&
            touch.absoluteX <= input.pageX + input.width + padding &&
            touch.absoluteY >= input.pageY - padding &&
            touch.absoluteY <= input.pageY + input.height + padding
          ) {
            GestureStateManager.fail(event.handlerTag);
            return;
          }
          // Reserve the touched child before either 400ms native timer can activate.
          if (nested && dragOwner.value === null)
            dragOwner.value = event.handlerTag;
        },
        onActivate: event => {
          'worklet';
          // A late iOS long-press activation still belongs to the excluded touch.
          if (startsOnControl.value) {
            GestureStateManager.fail(event.handlerTag);
            return;
          }
          activateDrag?.(event);
        },
        onTouchesUp: releaseReservation,
        onTouchesCancel: releaseReservation,
      }) satisfies PanGestureConfig,
    [
      activateDrag,
      config,
      handleOnly,
      focusedInput,
      raisedControls,
      startsOnControl,
      nested,
      dragOwner,
      releaseReservation,
    ],
  );
  const gesture = usePanGesture(bodyConfig);
  const bodyHandlerTag = gesture.handlerTag;
  const handleConfig = useMemo<PanGestureConfig>(
    () => ({
      enabled: config.enabled,
      // A nested handle owns the touch before any enclosing body long-press.
      block: [
        gesture,
        ...(parentBodies ?? []),
        ...(viewportGesture ? [viewportGesture] : []),
      ],
      activateAfterLongPress: 0,
      shouldCancelWhenOutside: false,
      onActivate: event => {
        'worklet';
        // A handle takes over its own body's unstarted touch reservation.
        if (!drag.value && dragOwner.value === bodyHandlerTag)
          dragOwner.value = null;
        activateDrag?.(event);
      },
      onUpdate: config.onUpdate,
      onDeactivate: config.onDeactivate,
      onFinalize: config.onFinalize,
    }),
    [
      config.enabled,
      config.onUpdate,
      config.onDeactivate,
      config.onFinalize,
      gesture,
      parentBodies,
      viewportGesture,
      drag,
      dragOwner,
      bodyHandlerTag,
      activateDrag,
    ],
  );
  const handleGesture = usePanGesture(handleConfig);
  return { gesture, handleGesture };
}
