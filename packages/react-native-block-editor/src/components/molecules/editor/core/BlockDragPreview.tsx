/**
 * Detached native snapshot preview for an already rendered RTE block.
 * @author Bin Huang
 * @date 2026-11-03
 */
import React, { type ComponentProps } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { RtePortal } from '../RtePortal';
import { RteDragSnapshotView } from './RteDragSnapshotView';
import { sortableBlockStyles as styles } from './sortableBlockStyles';

export function BlockDragPreview({
  onLayout,
  sourceTag,
  style,
}: {
  onLayout(): void;
  sourceTag?: number | null;
  style: ComponentProps<typeof Animated.View>['style'];
}) {
  return (
    <RtePortal>
      <Animated.View
        testID="rte-block-drag-preview"
        onLayout={onLayout}
        pointerEvents="none"
        style={[styles.preview, style]}
      >
        <RteDragSnapshotView sourceTag={sourceTag} />
        <View pointerEvents="none" style={styles.previewBorder} />
      </Animated.View>
    </RtePortal>
  );
}
