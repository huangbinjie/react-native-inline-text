/**
 * @author zhengzhu
 * @date 2026-11-03
 * @description Event-driven, public-RN viewport intersection (no native Canary/private API).
 *
 * ## 文件组织
 * - viewportGeometry.ts: window-coordinate intersection and native measurement.
 * - viewportMeasurements.ts: shared one-shot event batching, not a recurring frame loop.
 *
 * Layout/scroll/dimension events schedule measurement. A bare ScrollView must be wired
 * with VisibilityViewport + notifyScroll; onLayout alone cannot observe scrolling.
 * This is geometric clipping, not occlusion detection (modals, opacity, z-order).
 */
import React, {
  type ReactNode,
  type RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  View,
  type ViewInstance,
  type ViewProps,
} from 'react-native';

import {
  type ViewportRect,
  getViewportIntersectionRatio,
  measureViewportRect,
} from './viewportGeometry';
import {
  cancelViewportMeasurement,
  scheduleViewportMeasurement,
} from './viewportMeasurements';

interface ViewportBoundary {
  viewRef: RefObject<ViewInstance | null>;
  parent: ViewportBoundary | null;
  active: boolean;
  notifyScroll: () => void;
  subscribe: (listener: () => void) => () => void;
}

const ViewportContext = createContext<ViewportBoundary | null>(null);

// An event emitter is mutable external bookkeeping, not render state or a native ref.
const createViewportEvents = () => {
  const listeners = new Set<() => void>();
  return {
    notifyScroll: () => listeners.forEach(listener => listener()),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export interface VisibilityViewportProps extends Omit<ViewProps, 'children'> {
  children: (notifyScroll: () => void) => ReactNode;
  /** Reuse an existing native View ref (e.g. drawer surface measurement). */
  viewRef?: RefObject<ViewInstance | null>;
  /** Explicit host lifecycle gate; false reports zero, including retained drawers. */
  active?: boolean;
}

/** A real View replaces the existing viewport shell; never put this in scroll content. */
export const VisibilityViewport = ({
  children,
  viewRef,
  active = true,
  onLayout,
  ...restProps
}: VisibilityViewportProps) => {
  const internalRef = useRef<ViewInstance>(null);
  const parent = useContext(ViewportContext);
  const { notifyScroll, subscribe } = useMemo(() => createViewportEvents(), []);
  const boundary = useMemo(
    () => ({
      viewRef: viewRef ?? internalRef,
      parent,
      active,
      subscribe,
      notifyScroll,
    }),
    [viewRef, parent, active, subscribe, notifyScroll],
  );

  return (
    <ViewportContext.Provider value={boundary}>
      <View
        {...restProps}
        ref={viewRef ?? internalRef}
        collapsable={false}
        onLayout={event => {
          notifyScroll();
          onLayout?.(event);
        }}
      >
        {children(notifyScroll)}
      </View>
    </ViewportContext.Provider>
  );
};

const noop = () => {};

/** Scroll adapters notify the nearest boundary; descendants also subscribe to ancestors. */
export const useNotifyViewportScroll = (): (() => void) =>
  useContext(ViewportContext)?.notifyScroll ?? noop;

export interface ViewportIntersection {
  /** False for unknown bare hosts: geometric window measurement is not scroll tracking. */
  hasViewport: boolean;
  /** All registered ancestor lifecycle gates, independent of geometry; true without a provider. */
  isActive: boolean;
  /** Visible area / total target area, clipped by the window and all ancestor viewports. */
  ratio: number;
  isVisible: boolean;
  /** Attach to target onLayout; also call after externally driven transforms settle. */
  measure: () => void;
}

/** Initial/invalid geometry is invisible. No provider still measures against the real window. */
export const useViewportIntersection = (
  targetRef: RefObject<ViewInstance | null>,
): ViewportIntersection => {
  const boundary = useContext(ViewportContext);
  const [ratio, setRatio] = useState(0);
  const requestRef = useRef<(() => void) | null>(null);
  const measure = useCallback(() => requestRef.current?.(), []);

  useEffect(() => {
    let alive = true;
    let generation = 0;
    const boundaries: ViewportBoundary[] = [];
    for (let ancestor = boundary; ancestor; ancestor = ancestor.parent) {
      boundaries.push(ancestor);
    }
    const publish = (nextRatio: number) => {
      if (alive) setRatio(nextRatio);
    };
    const runMeasurement = () => {
      const epoch = generation;
      const target = targetRef.current;
      if (!target || boundaries.some(ancestor => !ancestor.active)) {
        publish(0);
        return;
      }
      const views = [
        target,
        ...boundaries.map(ancestor => ancestor.viewRef.current),
      ];
      if (
        views.some(view => !view || typeof view.measureInWindow !== 'function')
      ) {
        publish(0);
        return;
      }
      const { width, height } = Dimensions.get('window');
      const rectangles: ViewportRect[] = [{ x: 0, y: 0, width, height }];
      let remaining = views.length;
      let targetRectangle: ViewportRect | undefined;
      views.forEach((view, index) => {
        // Null/method guards above establish that every view is measurable.
        measureViewportRect(view!, rectangle => {
          if (!alive || epoch !== generation || targetRef.current !== target)
            return;
          if (index === 0) targetRectangle = rectangle;
          else rectangles.push(rectangle);
          remaining -= 1;
          if (remaining === 0 && targetRectangle) {
            publish(getViewportIntersectionRatio(targetRectangle, rectangles));
          }
        });
      });
    };
    const requestMeasurement = () => {
      // Invalidate pending native callbacks at event time, not the next frame.
      generation += 1;
      scheduleViewportMeasurement(runMeasurement);
    };
    requestRef.current = requestMeasurement;
    const unsubscribers = boundaries.map(ancestor =>
      ancestor.subscribe(requestMeasurement),
    );
    const dimensionsSubscription = Dimensions.addEventListener(
      'change',
      requestMeasurement,
    );
    requestMeasurement();
    return () => {
      alive = false;
      generation += 1;
      requestRef.current = null;
      cancelViewportMeasurement(runMeasurement);
      dimensionsSubscription.remove();
      unsubscribers.forEach(unsubscribe => unsubscribe());
    };
  }, [boundary, targetRef]);

  // Lifecycle is synchronous render state, not asynchronously measured geometry.
  // Fullscreen consumers may bypass clipping, but must never bypass an inactive host.
  let isActive = true;
  for (let ancestor = boundary; ancestor; ancestor = ancestor.parent) {
    if (!ancestor.active) {
      isActive = false;
      break;
    }
  }
  const visibleRatio = isActive ? ratio : 0;
  return {
    ratio: visibleRatio,
    isVisible: visibleRatio > 0,
    hasViewport: boundary !== null,
    isActive,
    measure,
  };
};
