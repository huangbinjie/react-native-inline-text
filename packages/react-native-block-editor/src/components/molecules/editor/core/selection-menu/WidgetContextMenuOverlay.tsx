/**
 * Screen-space context menu with one anchored presentation for every Widget.
 * @author Bin Huang
 * @date 2026-10-08
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  View,
  type ViewInstance,
  useWindowDimensions,
} from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

import { AppPressable } from "../../../../atoms/ui/AppPressable";

import { RtePortal } from '../../RtePortal';
import type { ScrollablePopoverRef } from '../../hooks/useScrollPopoverIntoView';
import { WidgetSelectionMenu } from './WidgetSelectionMenu';
import { type MenuAnchorRect, contextMenuLayout } from './contextMenuLayout';
import type { WidgetMenuItem } from './types';

interface WidgetContextMenuOverlayProps {
  anchor: MenuAnchorRect;
  // RN 0.87：`View` 是组件函数类型、不携带 measureInWindow；宿主传入的是 ref
  // 实参（HostInstance = 根导出的 ViewInstance），故用 ViewInstance。
  blockRef?: ViewInstance;
  scrollRef?: React.RefObject<ScrollablePopoverRef | null>;
  scrollOffsetRef?: React.RefObject<number>;
  items: readonly WidgetMenuItem[];
  onClosed(): void;
  onActionError(error: unknown): void;
}

const OPEN_DURATION = 220;
const CLOSE_DURATION = 160;

export function WidgetContextMenuOverlay({
  anchor,
  blockRef,
  scrollRef,
  scrollOffsetRef,
  items,
  onClosed,
  onActionError,
}: WidgetContextMenuOverlayProps) {
  const window = useWindowDimensions();
  const [openingWindow] = useState(() => ({
    width: window.width,
    height: window.height,
  }));
  useEffect(() => {
    // A frozen anchor belongs to one viewport. Dismiss instead of animating
    // towards stale geometry after rotation or a window resize.
    if (
      window.width !== openingWindow.width ||
      window.height !== openingWindow.height
    )
      onClosed();
  }, [window.width, window.height, openingWindow, onClosed]);
  const [layout, setLayout] = useState<ReturnType<
    typeof contextMenuLayout
  > | null>(() =>
    scrollRef?.current
      ? null
      : contextMenuLayout(
          anchor,
          {
            width: openingWindow.width,
            height: openingWindow.height,
            top: initialWindowMetrics?.insets.top ?? 0,
            bottom: initialWindowMetrics?.insets.bottom ?? 0,
          },
          items,
        ),
  );
  useEffect(() => {
    if (!scrollRef?.current) return;
    let cancelled = false;
    const measure = (node: unknown): Promise<MenuAnchorRect | null> =>
      new Promise(resolve => {
        const view = node as ViewInstance | undefined;
        if (!view?.measureInWindow) return resolve(null);
        view.measureInWindow((x, y, width, height) =>
          resolve({ x, y, width, height }),
        );
      });
    void (async () => {
      const host = await measure(scrollRef?.current);
      const viewport = {
        width: openingWindow.width,
        height: openingWindow.height,
        top: Math.max(initialWindowMetrics?.insets.top ?? 0, host?.y ?? 0),
        bottom: Math.max(
          initialWindowMetrics?.insets.bottom ?? 0,
          host ? openingWindow.height - host.y - host.height : 0,
        ),
      };
      const initial = contextMenuLayout(anchor, viewport, items);
      const desiredMenuY = anchor.y + anchor.height + 12;
      const delta = desiredMenuY - initial.menuY;
      if (cancelled) return;
      if (
        Math.abs(delta) > 1 &&
        scrollRef?.current?.scrollTo &&
        scrollOffsetRef
      ) {
        // Finish the single host adjustment before showing the menu. Opening a
        // child never scrolls or remeasures the frozen root frame.
        scrollRef.current.scrollTo({
          y: Math.max(0, scrollOffsetRef.current + delta),
          animated: false,
        });
        await new Promise<void>(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      }
      const currentAnchor = (await measure(blockRef)) ?? anchor;
      if (!cancelled)
        setLayout(contextMenuLayout(currentAnchor, viewport, items));
    })();
    return () => {
      cancelled = true;
    };
    // The selection owns one immutable menu tree and anchor until dismissal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [progress] = useState(() => new Animated.Value(0));
  const reducedMotionRef = useRef(false);
  const closeRef = useRef<Promise<void> | null>(null);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!layout) return;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (cancelled) return;
      reducedMotionRef.current = reduced;
      animationRef.current = Animated.timing(progress, {
        toValue: 1,
        duration: reduced ? 0 : OPEN_DURATION,
        useNativeDriver: true,
      });
      animationRef.current.start();
    });
    return () => {
      cancelled = true;
      animationRef.current?.stop();
    };
  }, [progress, layout]);

  const close = () => {
    if (closeRef.current) return closeRef.current;
    setClosing(true);
    animationRef.current?.stop();
    closeRef.current = new Promise<void>(resolve => {
      animationRef.current = Animated.timing(progress, {
        toValue: 0,
        duration: reducedMotionRef.current ? 0 : CLOSE_DURATION,
        useNativeDriver: true,
      });
      animationRef.current.start(() => {
        onClosed();
        resolve();
      });
    });
    return closeRef.current;
  };

  if (!layout) return null;

  return (
    <RtePortal>
      <View
        style={StyleSheet.absoluteFill}
        accessibilityViewIsModal
        pointerEvents="auto"
      >
        <AppPressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss block menu"
          style={StyleSheet.absoluteFill}
          onPress={() => {
            void close();
          }}
        />
        <Animated.View
          pointerEvents={closing ? 'none' : 'box-none'}
          style={{
            position: 'absolute',
            left: layout.menuX,
            top: layout.menuY,
            width: layout.width,
            opacity: progress,
          }}
        >
          <WidgetSelectionMenu
            width={layout.width}
            reservedHeight={layout.reservedHeight}
            maxHeight={layout.availableHeight}
            items={items}
            onClose={close}
            onActionError={onActionError}
          />
        </Animated.View>
      </View>
    </RtePortal>
  );
}
