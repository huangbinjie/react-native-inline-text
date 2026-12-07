import { useMemo } from 'react';
import { Keyboard, StyleSheet, type ViewInstance } from 'react-native';

import {
  DROPDOWN_GAP,
  DROPDOWN_MAX_HEIGHT,
  VERTICAL_MARGIN,
} from './constants';
import { computeDropdownPosition, computeShowAbove } from './positioning';
import type { DropdownMenuProps, TriggerRect } from './types';

interface UseDropdownMenuGeometryParams {
  contentStyle: DropdownMenuProps['contentStyle'];
  fullWidth: DropdownMenuProps['fullWidth'];
  horizontalAlignment: DropdownMenuProps['horizontalAlignment'];
  lockedShowAbove: boolean;
  matchTriggerWidth: DropdownMenuProps['matchTriggerWidth'];
  maxWidth: DropdownMenuProps['maxWidth'];
  rect: TriggerRect | null;
  hostRect: TriggerRect | null;
  screenHeight: number;
  screenWidth: number;
  respectKeyboard: boolean;
  placement: NonNullable<DropdownMenuProps['placement']>;
}

export function useDropdownMenuGeometry({
  contentStyle,
  fullWidth,
  horizontalAlignment,
  lockedShowAbove,
  matchTriggerWidth,
  maxWidth,
  rect,
  hostRect,
  screenHeight,
  screenWidth,
  respectKeyboard,
  placement,
}: UseDropdownMenuGeometryParams) {
  const hostTop = hostRect?.y ?? 0;
  const hostBottom = hostRect ? hostRect.y + hostRect.height : screenHeight;
  const visible = Boolean(rect);
  const currentKeyboardMetrics = visible ? Keyboard.metrics() : undefined;
  const keyboardScreenY =
    respectKeyboard && visible && Keyboard.isVisible() && currentKeyboardMetrics
      ? currentKeyboardMetrics.screenY
      : screenHeight;
  const visibleBottom = respectKeyboard
    ? Math.min(hostBottom, keyboardScreenY)
    : hostBottom;

  const availableSpaceBelow = useMemo(() => {
    if (!rect) return 0;
    return Math.max(
      0,
      visibleBottom - (rect.y + rect.height + DROPDOWN_GAP) - VERTICAL_MARGIN,
    );
  }, [rect, visibleBottom]);

  const availableSpaceAbove = useMemo(() => {
    if (!rect) return 0;
    return Math.max(0, rect.y - DROPDOWN_GAP - VERTICAL_MARGIN - hostTop);
  }, [hostTop, rect]);

  const showAbove = useMemo(
    () =>
      computeShowAbove(
        rect,
        placement,
        availableSpaceAbove,
        availableSpaceBelow,
      ),
    [availableSpaceAbove, availableSpaceBelow, placement, rect],
  );

  const flattenedContentStyle = StyleSheet.flatten(contentStyle);
  const contentMaxHeight = flattenedContentStyle?.maxHeight;
  const dropdownMaxHeight = useMemo(() => {
    const availableSpace = lockedShowAbove
      ? availableSpaceAbove
      : availableSpaceBelow;
    if (availableSpace <= 0) return 0;
    return Math.min(
      DROPDOWN_MAX_HEIGHT,
      availableSpace,
      typeof contentMaxHeight === 'number'
        ? Math.max(0, contentMaxHeight)
        : Infinity,
    );
  }, [
    availableSpaceAbove,
    availableSpaceBelow,
    contentMaxHeight,
    lockedShowAbove,
  ]);

  const dropdownPosition = useMemo(
    () =>
      computeDropdownPosition({
        contentStyle,
        fullWidth,
        lockedShowAbove,
        matchTriggerWidth,
        horizontalAlignment,
        maxWidth,
        rect,
        containerRect: hostRect,
        screenHeight,
        screenWidth,
      }),
    [
      fullWidth,
      lockedShowAbove,
      matchTriggerWidth,
      horizontalAlignment,
      maxWidth,
      rect,
      hostRect,
      screenHeight,
      screenWidth,
      contentStyle,
    ],
  );

  const isAutoWidthPanel =
    dropdownPosition.width == null && flattenedContentStyle?.width == null;

  return {
    dropdownMaxHeight,
    dropdownPosition,
    flattenedContentStyle,
    hostBottom,
    hostTop,
    isAutoWidthPanel,
    showAbove,
    visibleBottom,
  };
}

export function getHostRect(
  surface: ViewInstance | null | undefined,
  callback: (rect: TriggerRect | null) => void,
) {
  if (surface?.measureInWindow) {
    surface.measureInWindow((x, y, width, height) =>
      callback({ x, y, width, height }),
    );
    return true;
  }
  callback(null);
  return false;
}
