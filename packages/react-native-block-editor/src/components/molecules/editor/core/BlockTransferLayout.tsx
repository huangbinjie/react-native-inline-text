/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description Publish visible sortable list geometry while a document block is dragging.
 */
import { useCallback, useContext, useLayoutEffect, useMemo } from 'react';
import Animated, {
  type AnimatedRef,
  type SharedValue,
  measure,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { BlockTransferContext, type BlockTransferRow } from './blockTransfer';
import { sortableBlockStyles as styles } from './sortableBlockStyles';
import type {
  SortableBlockListProps,
  SortableItemLayout,
} from './sortableBlockTypes';

export function BlockTransferLayout({
  transferList,
  boundsRef,
  indexById,
  rowLayouts,
}: {
  transferList: NonNullable<
    SortableBlockListProps<{ id: string }>['transferList']
  >;
  boundsRef: AnimatedRef<Animated.View>;
  indexById: Record<string, number>;
  rowLayouts: SharedValue<Record<string, SortableItemLayout>>;
}) {
  const transfer = useContext(BlockTransferContext);
  const {
    id: transferListId,
    ownerId,
    itemIds: transferItemIds,
  } = transferList;
  const ids = useMemo(
    () =>
      transferItemIds ??
      Object.keys(indexById).sort((a, b) => indexById[a] - indexById[b]),
    [transferItemIds, indexById],
  );
  const transferLayouts = transfer?.layouts;
  const transferActiveList = transfer?.activeList;
  const transferDestination = transfer?.destination;
  const transferFrame = useFrameCallback(() => {
    'worklet';
    if (!transferLayouts || !transferActiveList?.value) return;
    const bounds = measure(boundsRef);
    if (!bounds || bounds.height <= 0) return;
    const rows: BlockTransferRow[] = [];
    for (let index = 0; index < ids.length; index++) {
      const id = ids[index];
      const row = rowLayouts.value[id];
      if (row?.height > 0) rows.push({ ...row, id, index });
    }
    const { pageX, pageY, width, height } = bounds;
    transferLayouts.modify(layouts => {
      'worklet';
      layouts[transferListId] = {
        pageX,
        pageY,
        width,
        height,
        rows,
        count: ids.length,
        ownerId,
      };
      return layouts;
    });
  }, false);
  const setTransferMeasuring = useCallback(
    (active: boolean) => {
      transferFrame.setActive(active);
    },
    [transferFrame],
  );
  useAnimatedReaction(
    () => Boolean(transferActiveList?.value),
    (active, previous) => {
      if (active !== previous) scheduleOnRN(setTransferMeasuring, active);
    },
  );
  useLayoutEffect(
    () => () => {
      if (transferLayouts) {
        const { [transferListId]: _closed, ...visible } = transferLayouts.value;
        transferLayouts.value = visible;
      }
    },
    [transferLayouts, transferListId],
  );
  const transferLine = useAnimatedStyle(() => {
    const drop = transferDestination?.value;
    const own = transferLayouts?.value[transferListId];
    return {
      opacity: drop && own && drop.id === transferListId ? 1 : 0,
      transform: [{ translateY: drop && own ? drop.y - own.pageY : 0 }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dropLine, transferLine]}
    />
  );
}
