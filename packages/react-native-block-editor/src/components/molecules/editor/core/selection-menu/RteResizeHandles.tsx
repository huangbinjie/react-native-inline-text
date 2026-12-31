/**
 * @author 黄斌杰
 * @date 2026-11-20
 * @description Eight edit handles with a UI thread preview of the selected bounds.
 */
import { useMemoizedFn } from 'ahooks';
import { useLayoutEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  GestureDetector,
  GestureStateManager,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from "../../../../../themes/appTheme";
import { logDebug } from "../../../../../utils/system/logger";

import { EDITOR_BLOCK_SELECTION_BORDER } from '../../constants';
import { useSortableDrag } from '../SortableBlockList';
import type { BlockControlHitArea } from '../sortableBlockTypes';
import {
  WIDGET_RESIZE_DIRECTION,
  type WidgetResizeDirection,
  type WidgetResizeLayout,
  type WidgetResizeSize,
} from './types';

const MIN_SIZE = 20;
const HANDLE_HIT_SIZE = 44;
const DOT_SIZE = 8;
const PRESSED_DOT_SCALE = 1.5;
const STROKE = EDITOR_BLOCK_SELECTION_BORDER.borderWidth;
const TINT = EDITOR_BLOCK_SELECTION_BORDER.borderColor;

// Web origin/release: lexical/nodes/utilities/resize/LexicalResizeHandles.tsx:904–976,1038–1108.
const HANDLES = [
  { name: 'NW', x: -1, y: -1 },
  { name: 'N', x: 0, y: -1 },
  { name: 'NE', x: 1, y: -1 },
  { name: 'W', x: -1, y: 0 },
  { name: 'E', x: 1, y: 0 },
  { name: 'SW', x: -1, y: 1 },
  { name: 'S', x: 0, y: 1 },
  { name: 'SE', x: 1, y: 1 },
] as const;

type ResizeBounds = WidgetResizeSize & { left: number; top: number };

export interface RteResizeHandlesProps {
  layout: WidgetResizeLayout;
  direction?: WidgetResizeDirection;
  maxWidth: number;
  minWidth?: number;
  minHeight?: number;
  siblingWidth?: number;
  onCommit(size: WidgetResizeSize): boolean;
}

export function RteResizeHandles({
  layout,
  direction: defaultDirection = WIDGET_RESIZE_DIRECTION.BOTH,
  maxWidth,
  minWidth: defaultMinWidth = MIN_SIZE,
  minHeight = MIN_SIZE,
  siblingWidth,
  onCommit,
}: RteResizeHandlesProps) {
  const {
    width,
    height,
    handleDirection: direction = defaultDirection,
    minWidth = defaultMinWidth,
  } = layout;
  const raiseControls = useSortableDrag()?.raiseControls;
  const frameRef = useAnimatedRef<Animated.View>();
  const handles = useMemo(() => {
    // Adjacent handles are half an edge apart. Keep their touch regions disjoint.
    const hitWidth = Math.min(HANDLE_HIT_SIZE, (width - STROKE) / 2);
    const hitHeight = Math.min(HANDLE_HIT_SIZE, (height - STROKE) / 2);
    return HANDLES.filter(({ x, y }) => {
      if (direction === WIDGET_RESIZE_DIRECTION.HORIZONTAL) return y === 0;
      if (direction === WIDGET_RESIZE_DIRECTION.VERTICAL) return x === 0;
      return true;
    }).map(handle => ({
      handle,
      area: {
        left: (width + handle.x * (width - STROKE) - hitWidth) / 2,
        top: (height + handle.y * (height - STROKE) - hitHeight) / 2,
        width: hitWidth,
        height: hitHeight,
      },
    }));
  }, [direction, width, height]);
  const maxHeight = Math.max(height, useWindowDimensions().height);
  const { t } = useTranslation();
  const draft = useSharedValue<ResizeBounds | null>(null);
  const commit = useMemoizedFn((size: WidgetResizeSize) => {
    if (!onCommit(size)) draft.value = null;
  });
  useLayoutEffect(() => {
    draft.value = null;
  }, [draft, width, height, direction]);
  useLayoutEffect(
    () =>
      raiseControls?.({
        ref: frameRef,
        areas: handles.map(({ area }) => area),
      }),
    [frameRef, handles, raiseControls],
  );

  const wrapStyle = useAnimatedStyle(() => ({
    opacity:
      draft.value &&
      siblingWidth !== undefined &&
      draft.value.width + siblingWidth > maxWidth
        ? 1
        : 0,
  }));
  return (
    <Animated.View
      ref={frameRef}
      collapsable={false}
      style={[StyleSheet.absoluteFill, styles.overlay]}
      pointerEvents="box-none"
      testID="rte-selection-border"
    >
      {([false, true] as const).map(farEdge => (
        <ResizeOutline
          key={String(farEdge)}
          draft={draft}
          width={width}
          height={height}
          farEdge={farEdge}
        />
      ))}
      {siblingWidth !== undefined ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          style={[styles.wrap, { top: height }, wrapStyle]}
        >
          <Text style={styles.wrapLabel}>
            {t('event:ResizeWrapsToNextLine')}
          </Text>
        </Animated.View>
      ) : null}
      {handles.map(({ handle, area }) => (
        <ResizeHandle
          key={handle.name}
          handle={handle}
          area={area}
          draft={draft}
          width={width}
          height={height}
          maxWidth={maxWidth}
          minWidth={Math.min(width, minWidth)}
          minHeight={Math.min(height, minHeight)}
          maxHeight={maxHeight}
          commit={commit}
        />
      ))}
    </Animated.View>
  );
}

function ResizeOutline({
  draft,
  width,
  height,
  farEdge,
}: {
  draft: SharedValue<ResizeBounds | null>;
  width: number;
  height: number;
  farEdge: boolean;
}) {
  const horizontal = useAnimatedStyle(() => {
    const rect = draft.value;
    const y =
      (rect?.top ?? 0) + (farEdge ? (rect?.height ?? height) - STROKE : 0);
    return {
      transform: [
        { translateX: rect?.left ?? 0 },
        { translateY: y },
        { scaleX: (rect?.width ?? width) / width },
      ],
    };
  });
  const vertical = useAnimatedStyle(() => {
    const rect = draft.value;
    const x =
      (rect?.left ?? 0) + (farEdge ? (rect?.width ?? width) - STROKE : 0);
    return {
      transform: [
        { translateX: x },
        { translateY: rect?.top ?? 0 },
        { scaleY: (rect?.height ?? height) / height },
      ],
    };
  });
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[styles.stroke, { width, height: STROKE }, horizontal]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.stroke, { width: STROKE, height }, vertical]}
      />
    </>
  );
}

/* eslint-disable react-hooks/immutability -- Reanimated worklet SharedValue writes. */
function ResizeHandle({
  handle: { name, x, y },
  area: { left, top, width: hitWidth, height: hitHeight },
  draft,
  width,
  height,
  maxWidth,
  minWidth,
  minHeight,
  maxHeight,
  commit,
}: {
  handle: (typeof HANDLES)[number];
  area: BlockControlHitArea;
  draft: SharedValue<ResizeBounds | null>;
  width: number;
  height: number;
  maxWidth: number;
  minWidth: number;
  minHeight: number;
  maxHeight: number;
  commit(size: WidgetResizeSize): void;
}) {
  const drag = useSortableDrag();
  const dragOwner = drag?.dragOwner;
  const bodyTags = drag?.bodyGestures.map(body => body.handlerTag);
  const pressed = useSharedValue(false);
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressed.value ? PRESSED_DOT_SCALE : 1 }],
  }));
  const style = useAnimatedStyle(() => {
    const rect = draft.value;
    return {
      transform: [
        {
          translateX:
            (rect?.left ?? 0) +
            ((x + 1) * ((rect?.width ?? width) - width)) / 2,
        },
        {
          translateY:
            (rect?.top ?? 0) +
            ((y + 1) * ((rect?.height ?? height) - height)) / 2,
        },
      ],
    };
  });
  const gesture = usePanGesture({
    block: drag?.bodyGestures,
    maxPointers: 1,
    minDistance: 2,
    shouldCancelWhenOutside: false,
    onTouchesDown: event => {
      'worklet';
      // An iOS body long-press can activate before this pan sees movement.
      pressed.value = true;
      if (__DEV__)
        scheduleOnRN(logDebug, 'RTE resize', 'Handle touch down', name);
      if (dragOwner) dragOwner.value = event.handlerTag;
      bodyTags?.forEach(tag => GestureStateManager.fail(tag));
    },
    onUpdate: event => {
      'worklet';
      let nextWidth = width;
      let nextHeight = height;
      if (x) {
        const min = y
          ? Math.max(minWidth, (minHeight * width) / height)
          : minWidth;
        nextWidth = Math.min(
          maxWidth,
          Math.max(min, width + x * event.translationX),
        );
        if (y) nextHeight = (nextWidth * height) / width;
      } else {
        nextHeight = Math.min(
          maxHeight,
          Math.max(minHeight, height + y * event.translationY),
        );
      }
      draft.value = {
        width: nextWidth,
        height: nextHeight,
        left: x < 0 ? width - nextWidth : 0,
        top: y < 0 ? height - nextHeight : 0,
      };
    },
    onDeactivate: event => {
      'worklet';
      const size = draft.value;
      if (
        event.canceled ||
        !size ||
        (size.width === width && size.height === height)
      ) {
        draft.value = null;
        return;
      }
      scheduleOnRN(commit, { width: size.width, height: size.height });
    },
    onFinalize: event => {
      'worklet';
      pressed.value = false;
      if (dragOwner?.value === event.handlerTag) dragOwner.value = null;
    },
  });
  return (
    // RNGH's native detector needs an in-flow child to size its own hit area.
    <Animated.View style={[styles.handle, { left, top }, style]}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityLabel={`Resize ${name}`}
          testID={`rte-resize-${name}`}
          style={[styles.hitTarget, { width: hitWidth, height: hitHeight }]}
        >
          <Animated.View pointerEvents="none" style={[styles.dot, dotStyle]} />
        </View>
      </GestureDetector>
    </Animated.View>
  );
}
/* eslint-enable react-hooks/immutability */

const styles = StyleSheet.create({
  overlay: { zIndex: 2 },
  stroke: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: TINT,
    transformOrigin: 'top left',
  },
  handle: { position: 'absolute', top: 0, left: 0 },
  hitTarget: { alignItems: 'center', justifyContent: 'center' },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    backgroundColor: TINT,
    borderColor: colors.white.a100,
    borderWidth: STROKE,
  },
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopColor: TINT,
    borderTopWidth: STROKE,
  },
  wrapLabel: {
    color: TINT,
    backgroundColor: colors.white.a100,
    fontSize: 11,
    alignSelf: 'flex-start',
  },
});
