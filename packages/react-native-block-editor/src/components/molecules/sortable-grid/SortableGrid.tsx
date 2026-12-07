import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { SECOND_MS } from "../../../constants/time";

import { FrozenItem } from './FrozenItem';
import { SortableItem } from './SortableItem';
import type { AutoScrollDirection, Pos, SortableGridProps } from './types';
import { DEFAULT_DRAG_SCALE, getPosition } from './worklets';

export type {
  SortableGridDragHandle,
  SortableGridInjectedProps,
  SortableGridRenderComponent,
  SortableGridProps,
} from './types';

/**
 * N 列可拖拽排序网格（含自动滚动）
 *
 * index-only 架构：
 * - count: 列表长度，变化时重置排序状态
 * - positionsSV: SharedValue<Pos[]> — 预计算每个 grid slot 的像素坐标
 * - orderListSV: SharedValue<number[]> — 可排序区的排序列表（唯一可变数据）
 * - onChange: drag end 时通知外部最新排序索引
 *
 * 自动滚动链：
 *   边缘检测(onUpdate) → autoScrollDir → targetScrollY(withTiming) → scrollY → scrollTo
 */
export function SortableGrid({
  count,
  columns = 1,
  gap = 8,
  itemSize,
  itemWidth: itemWidthProp,
  itemHeight: itemHeightProp,
  disabled,
  renderComponent,
  sortableMin = 0,
  sortableMax,
  dragScale = DEFAULT_DRAG_SCALE,
  dragBackgroundColor,
  autoScrollThreshold,
  autoScrollSpeed,
  onChange,
  onDragStart,
  onDragEnd,
  resetSignal,
  scrollable = true,
  externalScroll,
}: SortableGridProps) {
  const itemWidth = itemWidthProp ?? itemSize ?? 0;
  const itemHeight = itemHeightProp ?? itemSize ?? 0;
  const effectiveMax = sortableMax ?? count;
  const frozenCount = sortableMin;
  const activeId = useSharedValue<number | null>(null);

  // --- 滚动相关共享值 ---
  const scrollY = useSharedValue(0);
  const targetScrollY = useSharedValue(0);
  const autoScrollDir = useSharedValue<AutoScrollDirection>('none');
  const viewportHeightSV = useSharedValue(0);
  const scrollViewRef = useAnimatedRef<ScrollView>();
  const activeExternalScroll = scrollable ? undefined : externalScroll;
  const activeScrollViewRef =
    activeExternalScroll?.scrollViewRef ?? scrollViewRef;
  const activeScrollY = activeExternalScroll?.scrollY ?? scrollY;
  const activeViewportHeight =
    activeExternalScroll?.viewportHeight ?? viewportHeightSV;
  const externalContentHeight = activeExternalScroll?.contentHeight;
  const usesExternalScroll = activeExternalScroll !== undefined;

  const positionsSV = useSharedValue<Pos[]>([]);
  useEffect(() => {
    positionsSV.value = Array.from({ length: count }, (_, i) =>
      getPosition(i, columns, itemWidth, itemHeight, gap),
    );
  }, [count, columns, itemWidth, itemHeight, gap, positionsSV]);

  const frozenHeadIndices = useMemo(
    () => Array.from({ length: sortableMin }, (_, i) => i),
    [sortableMin],
  );

  const frozenTailIndices = useMemo(
    () =>
      Array.from({ length: count - effectiveMax }, (_, i) => effectiveMax + i),
    [count, effectiveMax],
  );

  const sortableIndices = useMemo(
    () =>
      Array.from(
        { length: effectiveMax - sortableMin },
        (_, i) => sortableMin + i,
      ),
    [sortableMin, effectiveMax],
  );

  const orderListSV = useSharedValue<number[]>([...sortableIndices]);

  const [firstIndex, setFirstIndex] = useState(sortableIndices[0] ?? 0);

  useEffect(() => {
    orderListSV.value = [...sortableIndices];
    setFirstIndex(sortableIndices[0] ?? 0);
  }, [count, sortableIndices, resetSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const internalOnChange = useCallback(() => {
    const indices = [...orderListSV.value];
    if (indices.length > 0) setFirstIndex(indices[0]);
    onChange?.(indices);
  }, [onChange, orderListSV]);

  // --- 容器尺寸 ---
  const totalRows = Math.ceil(count / columns);
  const contentHeight =
    totalRows * (itemHeight + gap) - (totalRows > 0 ? gap : 0);
  const containerWidth = columns * itemWidth + (columns - 1) * gap;

  // --- 滚动追踪 ---
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: event => {
      scrollY.value = event.contentOffset.y;
    },
  });

  // --- 自动滚动：方向 → targetScrollY ---
  useAnimatedReaction(
    () => autoScrollDir.value,
    (dir, prev) => {
      if (dir === prev) return;
      // 离开热区或改变方向，先取消上次动画；从当前实际 offset 继续，不追赶旧目标。
      cancelAnimation(targetScrollY);
      const start = activeScrollY.value;
      targetScrollY.value = start;
      if (dir === 'none' || activeId.value === null) return;

      const scrollContentHeight = externalContentHeight?.value ?? contentHeight;
      const maxScroll = Math.max(
        0,
        scrollContentHeight - activeViewportHeight.value,
      );
      const target = dir === 'down' ? maxScroll : 0;
      if (target === start) return;
      if (autoScrollSpeed !== undefined && autoScrollSpeed > 0) {
        // 时长随剩余距离增长，长列表也不会因固定时长而飞快滚到底。
        targetScrollY.value = withTiming(target, {
          duration: (Math.abs(target - start) / autoScrollSpeed) * SECOND_MS,
          easing: Easing.linear,
        });
      } else {
        targetScrollY.value = withTiming(target, { duration: 800 });
      }
    },
  );

  // --- 自动滚动：targetScrollY → scrollTo（scrollY 由 scroll handler 自然更新）---
  // 自滚动模式驱动内部 ScrollView；自然展开模式可经 externalScroll 驱动外层宿主。
  useAnimatedReaction(
    () => targetScrollY.value,
    (target, prev) => {
      if (target === prev) return;
      if (
        (scrollable || usesExternalScroll) &&
        activeId.value !== null &&
        autoScrollDir.value !== 'none'
      ) {
        scrollTo(activeScrollViewRef, 0, target, false);
      }
    },
  );

  // --- 拖拽状态通知：null→非 null（drag start）通知被拖 index；非 null→null（drag end）通知结束 ---
  useAnimatedReaction(
    () => activeId.value,
    (curr, prev) => {
      if (prev === null && curr !== null && onDragStart) {
        scheduleOnRN(onDragStart, curr);
      } else if (prev !== null && curr === null && onDragEnd) {
        scheduleOnRN(onDragEnd);
      }
    },
  );

  // --- orderList 变更通知：activeId===null（已释放）时触发 isFirst 更新 + 外部 onChange ---
  useAnimatedReaction(
    () => orderListSV.value,
    (newList, prevList) => {
      if (newList === prevList) return;
      if (activeId.value !== null) return;
      scheduleOnRN(internalOnChange);
    },
  );

  // --- 测量视口高度（通过 state + effect 间接更新 SV，避免 React Compiler 报错）---
  const [layoutHeight, setLayoutHeight] = useState(0);
  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    setLayoutHeight(e.nativeEvent.layout.height);
  }, []);
  useEffect(() => {
    viewportHeightSV.value = layoutHeight; // eslint-disable-line react-hooks/immutability
  }, [layoutHeight, viewportHeightSV]);

  // 未测量时（layoutHeight === 0，items 因下方门控也未渲染）禁滚：scrollEnabled=true
  // 的首帧窗口内，内层 pan 会抢先 begin 吞掉祖先滚动容器的手势（嵌套 ScrollView 最深
  // 优先），表现为宿主滚动「首次失败、第二次才正常」（onLayout 回传后才翻转）。
  // 布局回传后按真实内容高度判定，行为不变
  const scrollEnabled =
    contentHeight > 0 && layoutHeight > 0
      ? contentHeight > layoutHeight
      : false;

  // layoutHeight === 0 时容器尺寸未确定，跳过渲染避免 positionsSV 越界
  const items = layoutHeight > 0 && (
    <>
      {/* 冻结头部：位置 < sortableMin，不可拖拽 */}
      {frozenHeadIndices.map(dataIdx => (
        <FrozenItem
          key={`frozen-head-${dataIdx}`}
          dataIndex={dataIdx}
          isLast={dataIdx === count - 1}
          positions={positionsSV}
          itemWidth={itemWidth}
          itemHeight={itemHeight}
          renderComponent={renderComponent}
        />
      ))}

      {/* 可排序区：[sortableMin, sortableMax)，可拖拽排序 */}
      {sortableIndices.map(dataIdx => (
        <SortableItem
          key={dataIdx}
          id={dataIdx}
          dataIndex={dataIdx}
          isFirst={dataIdx === firstIndex}
          isLast={dataIdx === count - 1}
          disabled={disabled}
          dragScale={dragScale}
          dragBackgroundColor={dragBackgroundColor}
          autoScrollThreshold={autoScrollThreshold}
          frozenCount={frozenCount}
          positions={positionsSV}
          orderList={orderListSV}
          columns={columns}
          gap={gap}
          itemWidth={itemWidth}
          itemHeight={itemHeight}
          sortableCount={sortableIndices.length}
          containerWidth={containerWidth}
          containerHeight={contentHeight}
          activeId={activeId}
          scrollY={activeScrollY}
          autoScrollDir={autoScrollDir}
          viewportHeight={activeViewportHeight}
          externalScrollViewRef={activeExternalScroll?.scrollViewRef}
          usesExternalScroll={usesExternalScroll}
          renderComponent={renderComponent}
        />
      ))}

      {/* 冻结尾部：位置 >= sortableMax，不可拖拽 */}
      {frozenTailIndices.map(dataIdx => (
        <FrozenItem
          key={`frozen-tail-${dataIdx}`}
          dataIndex={dataIdx}
          isLast={dataIdx === count - 1}
          positions={positionsSV}
          itemWidth={itemWidth}
          itemHeight={itemHeight}
          renderComponent={renderComponent}
        />
      ))}
    </>
  );

  return (
    <GestureHandlerRootView style={styles.root} onLayout={handleLayout}>
      {scrollable ? (
        <Animated.ScrollView
          ref={scrollViewRef}
          style={styles.scrollView}
          contentContainerStyle={[
            styles.content,
            { width: containerWidth, height: contentHeight },
          ]}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          scrollEnabled={scrollEnabled}
          bounces={false}
        >
          {items}
        </Animated.ScrollView>
      ) : (
        // 无内层 ScrollView：items 容器为普通 View（position relative 基准与拖拽放大
        // 溢出可见语义与 ScrollView 模式等效）。触摸路径上无 UIScrollView，行身滑动
        // 直达祖先滚动容器（消费方声明「永不滚动」须恒定，翻转会导致 items 重挂载）
        <View
          style={[
            styles.content,
            styles.scrollView,
            { width: containerWidth, height: contentHeight },
          ]}
        >
          {items}
        </View>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'visible', // 允许拖拽放大溢出可见
  },
  scrollView: {
    flex: 1,
    overflow: 'visible', // iOS clipsToBounds=false，允许 content 溢出 viewport
  },
  content: {
    position: 'relative',
  },
});
