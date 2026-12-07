/**
 * Native iOS snapshot bridge for an already rendered RTE block.
 * @author OpenAI Codex <codex@openai.com>
 * @date 2026-11-04
 */
import React from 'react';
import {
  Platform,
  StyleSheet,
  UIManager,
  View,
  type ViewProps,
  requireNativeComponent,
} from 'react-native';

interface NativeRteDragSnapshotViewProps extends ViewProps {
  sourceTag?: number | null;
}

const isAvailable =
  Platform.OS === 'ios' &&
  Boolean(UIManager.getViewManagerConfig('RTEDragSnapshotView'));

const NativeRteDragSnapshotView = isAvailable
  ? requireNativeComponent<NativeRteDragSnapshotViewProps>(
      'RTEDragSnapshotView',
    )
  : null;

export function RteDragSnapshotView({
  sourceTag,
  style,
}: NativeRteDragSnapshotViewProps) {
  if (!NativeRteDragSnapshotView) return <View style={style} />;
  return (
    <NativeRteDragSnapshotView
      pointerEvents="none"
      sourceTag={sourceTag}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
