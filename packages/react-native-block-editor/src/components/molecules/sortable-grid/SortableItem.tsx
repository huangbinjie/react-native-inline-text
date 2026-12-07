import { useDebounceFn } from 'ahooks';
import type { ReactNode } from 'react';
import React, { useCallback, useMemo, useState } from 'react';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  measure,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from "../../../themes/appTheme";

import {
  getDragScrollDelta,
  getVerticalAutoScrollDirection,
} from './autoScroll';
import { dragActiveGate } from './dragGate';
import type { SortableItemProps } from './types';
import {
  MOVE_CONFIG,
  SCALE_CONFIG,
  clampVal,
  getOrder,
  getPosition,
} from './worklets';

/* eslint-disable react-hooks/immutability -- Reanimated SharedValue 的 .value 写入为误报（worklet/SV 标准模式，同 SortableGrid/Tabs） */

/**
 * 可拖拽排序元素（index-only）
 *
 * 核心机制：
 * - 碰撞交换：中心点 + getOrder 判定目标格，**33ms 防抖交换**（快速拖动只执行
 *   最后一个 swap，onStart cancel 残留、onEnd flush 立即执行）；worklet 侧
 *   pendingTarget 去重，仅目标位变化时调度
 * - 避让动画：useAnimatedReaction 监听 orderList.indexOf(dataIndex) 变化，
 *   非拖拽元素自动 withTiming 到新位置
 * - Handle：GestureDetector + Pan 手势包装，消费者包裹需要响应拖拽的区域
 * - 自动滚动：拖拽到视口边缘时触发，通过 scrollDelta 修正拖拽位置
 * - onChange：drag end 时通知 SortableGrid，由其转发给消费者
 * - 拾起反馈：可配置缩放 + Surface elevation 阴影 + 0.85 半透明
 */
export const SortableItem = React.memo(function SortableItem({
  id,
  dataIndex,
  isFirst,
  isLast,
  disabled,
  dragScale,
  dragBackgroundColor = colors.black.a5,
  autoScrollThreshold,
  frozenCount,
  positions,
  orderList,
  columns,
  gap,
  itemWidth,
  itemHeight,
  sortableCount,
  containerWidth,
  containerHeight,
  activeId,
  scrollY,
  autoScrollDir,
  viewportHeight,
  externalScrollViewRef,
  usesExternalScroll,
  renderComponent,
}: SortableItemProps) {
  const initialPos = getPosition(
    dataIndex,
    columns,
    itemWidth,
    itemHeight,
    gap,
  );
  // 拖拽几何状态收敛为单个 SV 对象（x/y 当前位置 + 起点 + 滚动基准 + 碰撞去重），
  // 每帧整体赋值；scale/opacity 为独立动画值（避免与每帧位置写入相互打断动画）
  const position = useSharedValue({
    x: initialPos.x,
    y: initialPos.y,
    startX: 0,
    startY: 0,
    startScrollY: 0,
    pendingTarget: -1,
  });
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  // 拾起态（JS 镜像，驱动 Surface elevation）：经 useAnimatedReaction 同步，
  // 拖拽开始/结束各一次单组件重渲染，panGesture 依赖不含该 state、不影响手势稳定
  const [isActive, setIsActive] = useState(false);

  // splice 交换：始终创建新数组确保 useAnimatedReaction 变更检测
  const doSwap = useCallback(
    (targetPos: number) => {
      'worklet';
      const myPos = orderList.value.indexOf(dataIndex);
      if (targetPos === myPos) {
        orderList.value = [...orderList.value];
        return;
      }
      const newList = [...orderList.value];
      newList.splice(myPos, 1);
      newList.splice(targetPos, 0, dataIndex);
      orderList.value = newList;
    },
    [orderList, dataIndex],
  );

  // 33ms 防抖交换：快速拖动只执行最后一个 swap（onStart cancel 残留、onEnd flush）
  const { run: debouncedSwap, cancel: cancelSwap } = useDebounceFn(
    (targetPos: number) => {
      if (activeId.value === id) doSwap(targetPos);
    },
    { wait: 33 },
  );

  const resetDragState = useCallback(() => {
    cancelSwap();
  }, [cancelSwap]);

  // orderList 变化时，非拖拽元素自动避让到新位置
  useAnimatedReaction(
    () => {
      const slot = orderList.value.indexOf(dataIndex);
      return {
        target: slot < 0 ? null : positions.value[slot + frozenCount],
        active: activeId.value === id,
      };
    },
    ({ target, active }, previous) => {
      // 同一排序槽也会因列数/卡宽变化而换坐标；不重置 orderList，保留拖拽后的顺序。
      // 同时订阅拾起态：拖拽中暂缓的几何变化在松手后仍须补齐。
      if (!target || active) return;
      if (
        !previous?.active &&
        target.x === previous?.target?.x &&
        target.y === previous?.target?.y
      )
        return;
      if (
        Math.abs(position.value.x - target.x) < 1 &&
        Math.abs(position.value.y - target.y) < 1
      )
        return;
      cancelAnimation(position);
      position.value = withTiming(
        { ...position.value, x: target.x, y: target.y },
        MOVE_CONFIG,
      );
    },
  );

  // 拾起态同步（JS 镜像）：activeId 变化 → 单组件重渲染切换 Surface elevation
  useAnimatedReaction(
    () => activeId.value === id,
    (cur, prev) => {
      if (cur !== prev) {
        scheduleOnRN(setIsActive, cur);
      }
    },
  );

  // 外层 ScrollView 自动滚动时，即使手指停在边缘不再产生 move event，也要同步
  // 推进拖拽元素的 grid 内容坐标和碰撞目标，保证元素始终贴着手指并连续让位。
  useAnimatedReaction(
    () => scrollY.value,
    (currentScrollY, previousScrollY) => {
      if (
        !usesExternalScroll ||
        activeId.value !== id ||
        previousScrollY === null ||
        currentScrollY === previousScrollY
      ) {
        return;
      }

      const nextY = clampVal(
        position.value.y + currentScrollY - previousScrollY,
        0,
        containerHeight - itemHeight,
      );
      position.value = { ...position.value, y: nextY };

      const gridPos = getOrder(
        position.value.x + itemWidth / 2,
        nextY + itemHeight / 2,
        columns,
        itemWidth,
        itemHeight,
        gap,
        sortableCount - 1 + frozenCount,
      );
      const targetPos = clampVal(gridPos - frozenCount, 0, sortableCount - 1);
      const myPos = orderList.value.indexOf(dataIndex);

      if (targetPos !== myPos && targetPos !== position.value.pendingTarget) {
        position.value = {
          ...position.value,
          pendingTarget: targetPos,
        };
        scheduleOnRN(debouncedSwap, targetPos);
      }
    },
  );

  const animatedStyle = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    left: 0,
    top: 0,
    width: itemWidth,
    height: itemHeight,
    transform: [
      { translateX: position.value.x },
      { translateY: position.value.y },
      { scale: scale.value },
    ],
    zIndex: activeId.value === id ? 100 : 1,
    opacity: opacity.value,
    backgroundColor: isActive ? dragBackgroundColor : 'transparent',
  }));

  // Pan 手势：滚动感知 + 边缘检测自动滚动
  // useMemo 保持手势配置稳定：拖拽期间组件重渲染（SortableGrid 的 layoutHeight/firstIndex 等 state 变化）时，
  // 若配置内联会触发 v3 hook 重新 setGestureHandlerConfig/注册手势 → 原生手势销毁重建 → 拖拽中断。必须保持 memoize。
  // 回调需显式 'worklet'：useMemo 包裹会破坏 Worklets Babel 插件对内联回调的自动 workletize（官方文档明确），
  // 不加则 Reanimated useHandler 在 dev 抛 "Passed handlers that are not worklets"；回调在 UI 线程执行，
  // JS 侧工作（防抖交换/onChange）经 scheduleOnRN 跳转，与 v3 默认模型一致。
  // react-hooks/immutability 对 Reanimated sharedValue 写入（.value =）为误报，抑制方式见文件头 disable

  const panGesture = usePanGesture(
    useMemo(
      () => ({
        enabled: !disabled,
        minDistance: 5,
        // 触摸按下属即置门控（worklet 直写，先于任何 move 判定）：祖先手势
        // （如抽屉 pull-to-close）在 UI 线程读它让位——向下拖的第一帧抽屉 pan
        // 就会尝试激活（其激活仅需 delta>0，早于本手势的 minDistance 5px），
        // 门控必须在 down 时机就位才能抢赢。松手/取消在 onDeactivate 复位。
        onTouchesDown: () => {
          'worklet';
          dragActiveGate.value = true;
        },
        onActivate: () => {
          'worklet';
          activeId.value = id;
          scale.value = withTiming(dragScale, SCALE_CONFIG);
          opacity.value = withTiming(0.85);
          const myPos = orderList.value.indexOf(dataIndex);
          const pos = positions.value[myPos + frozenCount];
          position.value = {
            ...position.value,
            x: pos.x,
            y: pos.y,
            startX: pos.x,
            startY: pos.y,
            startScrollY: scrollY.value,
            pendingTarget: -1,
          };
          scheduleOnRN(resetDragState);
        },
        onUpdate: event => {
          'worklet';
          // scrollDelta: 拖拽期间自动滚动导致的偏移量，修正拖拽位置
          const scrollDelta = getDragScrollDelta(
            position.value.startScrollY,
            scrollY.value,
            usesExternalScroll,
          );

          if (columns === 1) {
            position.value = {
              ...position.value,
              x: position.value.startX,
              y: clampVal(
                position.value.startY + event.translationY + scrollDelta,
                0,
                containerHeight - itemHeight,
              ),
            };
          } else {
            position.value = {
              ...position.value,
              x: clampVal(
                position.value.startX + event.translationX,
                0,
                containerWidth - itemWidth,
              ),
              y: clampVal(
                position.value.startY + event.translationY + scrollDelta,
                0,
                containerHeight - itemHeight,
              ),
            };
          }

          // 碰撞检测（中心点 + getOrder）；pendingTarget 去重，
          // 仅目标位变化时调度一次 33ms 防抖 swap（JS 线程）
          const centerX = position.value.x + itemWidth / 2;
          const centerY = position.value.y + itemHeight / 2;
          const myPos = orderList.value.indexOf(dataIndex);

          const gridPos = getOrder(
            centerX,
            centerY,
            columns,
            itemWidth,
            itemHeight,
            gap,
            sortableCount - 1 + frozenCount,
          );
          const targetPos = clampVal(
            gridPos - frozenCount,
            0,
            sortableCount - 1,
          );

          if (
            targetPos !== myPos &&
            targetPos !== position.value.pendingTarget
          ) {
            position.value.pendingTarget = targetPos;
            scheduleOnRN(debouncedSwap, targetPos);
          }

          // 外层滚动宿主用手指绝对坐标判断 header/footer 边缘；内部滚动模式
          // 继续使用 item 相对 viewport 的坐标。
          if (externalScrollViewRef) {
            const viewport = measure(externalScrollViewRef);
            if (!viewport) {
              autoScrollDir.value = 'none';
            } else {
              autoScrollDir.value = getVerticalAutoScrollDirection(
                event.absoluteY,
                viewport.pageY,
                viewport.height,
                autoScrollThreshold ?? itemHeight,
              );
            }
          } else {
            const viewportY = position.value.y - scrollY.value;
            autoScrollDir.value = getVerticalAutoScrollDirection(
              viewportY,
              0,
              viewportHeight.value,
              autoScrollThreshold ?? itemHeight,
            );
          }
        },
        onDeactivate: () => {
          'worklet';
          // 碰撞检测计算目标位置（与拖拽中判定同源）
          const centerX = position.value.x + itemWidth / 2;
          const centerY = position.value.y + itemHeight / 2;
          const gridPos = getOrder(
            centerX,
            centerY,
            columns,
            itemWidth,
            itemHeight,
            gap,
            sortableCount - 1 + frozenCount,
          );
          const targetPos = clampVal(
            gridPos - frozenCount,
            0,
            sortableCount - 1,
          );
          const finalPos = positions.value[targetPos + frozenCount];

          // Publish the final slot before clearing activeId so the position
          // reaction cannot animate the released item back to its old slot.
          doSwap(targetPos);
          scheduleOnRN(resetDragState);

          activeId.value = null;
          autoScrollDir.value = 'none';
          scale.value = withTiming(1, SCALE_CONFIG);
          opacity.value = withTiming(1);
          dragActiveGate.value = false;

          position.value = withTiming(
            { ...position.value, x: finalPos.x, y: finalPos.y },
            MOVE_CONFIG,
          );
        },
      }),
      [
        activeId,
        id,
        dragScale,
        scale,
        opacity,
        position,
        orderList,
        dataIndex,
        frozenCount,
        positions,
        scrollY,
        autoScrollDir,
        autoScrollThreshold,
        viewportHeight,
        externalScrollViewRef,
        usesExternalScroll,
        resetDragState,
        debouncedSwap,
        doSwap,
        columns,
        containerHeight,
        itemWidth,
        itemHeight,
        containerWidth,
        gap,
        sortableCount,
        disabled,
      ],
    ),
  );

  const Handle = useMemo(
    () =>
      function DragHandle({ children }: { children: ReactNode }) {
        return (
          <GestureDetector gesture={panGesture}>{children}</GestureDetector>
        );
      },
    [panGesture],
  );

  const RenderComponent = renderComponent.component;

  return (
    <Animated.View style={animatedStyle} pointerEvents="box-none">
      <RenderComponent
        index={dataIndex}
        isFirst={isFirst}
        isLast={isLast}
        Handle={Handle}
        {...renderComponent.props}
      />
    </Animated.View>
  );
});
