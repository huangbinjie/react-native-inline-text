/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description Own the editor drag preview through a cross-list drop.
 */
import React, {
  createContext,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { BlockDragPreview } from './BlockDragPreview';

export function useBlockDragPreviewValues() {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const size = useSharedValue({ width: 0, height: 0 });
  const opacity = useSharedValue(0);
  const ready = useSharedValue(false);
  const progress = useSharedValue(0);
  return useMemo(
    () => ({ x, y, scale, size, opacity, ready, progress }),
    [x, y, scale, size, opacity, ready, progress],
  );
}

type PreviewValues = ReturnType<typeof useBlockDragPreviewValues>;

export function AnimatedBlockDragPreview({
  sourceTag,
  values: { x, y, size, opacity, scale, ready },
}: {
  sourceTag: number | null;
  values: PreviewValues;
}) {
  const style = useAnimatedStyle(() => ({
    width: size.value.width,
    height: size.value.height,
    opacity: opacity.value,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: scale.value },
    ],
  }));
  return (
    <BlockDragPreview
      onLayout={() => {
        ready.value = true;
      }}
      sourceTag={sourceTag}
      style={style}
    />
  );
}

export const BlockDragPreviewContext = createContext<{
  values: PreviewValues;
  show(sourceTag: number | null): void;
  finish(): void;
  onLanding(callback: () => void): void;
} | null>(null);

export function BlockDragPreviewHost({ children }: React.PropsWithChildren) {
  const values = useBlockDragPreviewValues();
  const [preview, setPreview] = useState<{ sourceTag: number | null } | null>(
    null,
  );
  const landing = useRef<(() => void) | null>(null);
  const show = useCallback(
    (sourceTag: number | null) => setPreview({ sourceTag }),
    [],
  );
  const finish = useCallback(() => {
    setPreview(null);
    const callback = landing.current;
    landing.current = null;
    callback?.();
  }, []);
  const onLanding = useCallback((callback: () => void) => {
    landing.current = callback;
  }, []);
  const host = useMemo(
    () => ({ values, show, finish, onLanding }),
    [values, show, finish, onLanding],
  );
  return (
    <BlockDragPreviewContext.Provider value={host}>
      {children}
      {preview && (
        <AnimatedBlockDragPreview
          sourceTag={preview.sourceTag}
          values={values}
        />
      )}
    </BlockDragPreviewContext.Provider>
  );
}
