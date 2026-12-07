/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description AppDrawer 的下拉关闭手势（自 AppDrawer 抽出，行为不变）：RNGH
 *              `usePanGesture`（manualActivation）+ Reanimated 的跟手/惯性实现，
 *              含滚动位置判定、拖拽让位、双条件释放判定与 coast 惯性。
 *
 *              返回三个东西：
 *              - `pullToCloseGesture`：挂到整个抽屉内容外层（display:contents，不改布局）
 *              - `scrollNativeGesture`：挂到自定义滚动容器，与下拉 pan simultaneous
 *                （否则滚动容器激活原生 pan 会取消祖先的下拉 pan → 到顶后无法即时接管）
 *              - `scrollHandler` / `resetScrollY`：滚动容器 onScroll 写 scrollY（UI 线程
 *                实时），以及子屏新挂载时经 context 复位 scrollY
 *
 *              内部实现约定见各段注释（与 ./pullToClose 的纯函数配套：阈值/惯性参数与
 *              释放判定集中在那边，便于单测）。
 */
import { useCallback, useEffect, useMemo } from 'react';
import {
  GestureStateManager,
  useNativeGesture,
  usePanGesture,
} from 'react-native-gesture-handler';
import type { SharedValue } from 'react-native-reanimated';
import {
  cancelAnimation,
  useAnimatedScrollHandler,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { dragActiveGate } from '../sortable-grid/dragGate';
import {
  COAST_DECELERATION,
  PULL_TO_CLOSE_THRESHOLD,
  resolvePullReleaseAction,
} from './pullToClose';

/** 未越阈 / 低速释放的回弹：withTiming 单调归位（无弹簧振荡、不来回抖动） */
const PULL_BACK_TIMING = { duration: 220 };

export interface UsePullToCloseGestureOptions {
  /** 手势仅在抽屉可见 + 可下拉时启用 */
  enabled: boolean;
  /** 关闭动画目标位移（bottom 抽屉 = 屏幕高） */
  screenHeight: number;
  /** 关闭动画时长（必须与可见性 effect 的开/关动画一致，否则切换瞬间速度突变抖动） */
  animationDuration: number;
  /** Drawer 当前位移（SharedValue，手势读写） */
  translateY: SharedValue<number>;
  /** 关闭动作（worklet 经 scheduleOnRN 调回 JS） */
  onDismiss: () => void;
}

export function usePullToCloseGesture({
  enabled,
  screenHeight,
  animationDuration,
  translateY,
  onDismiss,
}: UsePullToCloseGestureOptions) {
  // 滚动位置完全走 SharedValue（UI 线程实时）：滚动容器的 onScroll worklet 写 scrollY.value，
  // 手势 worklet 读取它判断「滚动容器是否已到顶」来决定是否接管下拉（不经过 JS 线程）。
  const scrollY = useSharedValue(0);
  // 触摸按下时的 Drawer 位移（可能正在开/关动画中，非 0）
  const pullStartTranslateY = useSharedValue(0);
  // 上一帧手指 y（onTouchesMove 计算向下增量）
  const prevTouchY = useSharedValue(0);
  // 当前 pan 手势的 handlerTag（v3 hook 回调只传 event，手动激活需全局 GestureStateManager + tag）
  const pullGestureTag = useSharedValue(-1);

  // react-hooks/immutability 对 sharedValue 写入为误报（同 SortableItem）：
  // Reanimated 的 SharedValue 本就是可变容器，写入是唯一用途
  /* eslint-disable react-hooks/immutability */
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: e => {
      scrollY.value = e.contentOffset.y;
    },
  });

  // 滚动容器的原生手势：包在 BodyContainer（滚动容器）上，与下拉 pan 建立 simultaneous 关系。
  // 没有它时，滚动容器一旦激活原生 pan，UIKit 会取消/失败祖先上的下拉 pan → onTouchesMove 停止
  // 派发 → 滚动到顶后继续下拉无法即时接管（要等抬手指重按才行）。simultaneous 后 pan 在滚动期间
  // 保持存活，scrollY 归 0 时下一次下移事件立即激活接管。native 手势会直接附着到子视图（ScrollView），
  // 故能镜像滚动 pan 状态、参与仲裁。
  // 无参调用：库内模块级 EMPTY_NATIVE_CONFIG 常量，config/gesture 引用稳定。传内联 {} 会让
  // useClonedAndRemappedConfig 的 useMemo 每渲染失效、gesture 每渲染换引用，经 context 下发后
  // 引发消费方无谓重渲染
  const scrollNativeGesture = useNativeGesture();

  // 重置抽屉侧 scrollY（供子屏新挂载时经 context 调用）：新屏 offset 恒 0，
  // 沿用上一屏陈值（>0）会让下拉 pan 的「到顶判定」失效、首次下滑不接管
  const resetScrollY = useCallback(() => {
    scrollY.value = 0;
  }, [scrollY]);

  // 下拉关闭 Pan 手势（manualActivation，优先级按 flow chart）：
  // 1. 触摸按下：记录手指 y 与 Drawer 当前位移起点；若惯性滑行（coast）中重新按下，
  //    先 cancelAnimation 定格 → 手指从当前位置接管（按住期间始终跟手）；
  // 2. 移动中：仅当「手指下移（delta>0）且滚动容器已到顶（scrollY<=0；默认 View 无滚动恒成立）」
  //    才手动激活 → Drawer 跟手下拉。未接管时手势保持 possible，滚动容器原生滚动互不干扰；
  //    滚动中到顶后继续下拉（scrollY 归 0）→ 下一次下移事件即激活，无需抬手指无缝接管
  //    （simultaneousWith 滚动容器原生手势，滚动激活时本 pan 不被取消、touch 回调持续派发）。
  // 3. 松手（双条件判定见 ./pullToClose）：速度 ≥ 快速阈值或位移 ≥ 距离阈值任一成立 →
  //    直接滑出关闭；其余按释放速度 withDecay 惯性延续（coast）——滑行中越距离阈值瞬间
  //    decay 定格于 clamp 上界并 finished=true，无缝接关闭动画（不 停顿→回弹→再关）；
  //    行程不足自然衰减殆尽 → 平滑回弹归位（无振荡）。
  // 回调需显式 'worklet'（useMemo 包裹破坏自动 workletize，同 SortableItem）。
  const pullToCloseGesture = usePanGesture(
    useMemo(() => {
      // 关闭动画（close / coast 越阈两处复用）：目标（screenHeight）与时长（animationDuration）
      // 和开/关动画 effect 完全一致 —— visible=false 后 effect 从当前插值位置以相同参数重启，
      // 速度连续、无抖动（此前 160ms 与 effect 的 350ms 时长不同，切换瞬间速度突变导致视觉抖动）。
      // 仅 bottom 抽屉启用本手势，关闭目标恒为 screenHeight。不得自定义 easing/时长破坏该匹配。
      // 具名函数不在自动 workletize 白名单，必须显式 'worklet'（同 Spin 的 continueSpin）。
      const startDismiss = () => {
        'worklet';
        translateY.value = withTiming(screenHeight, {
          duration: animationDuration,
        });
        scheduleOnRN(onDismiss);
      };

      return {
        enabled,
        manualActivation: true,
        // 与滚动容器原生手势 simultaneous：滚动激活时本 pan 不被取消，onTouchesMove 持续派发
        simultaneousWith: [scrollNativeGesture],
        onTouchesDown: e => {
          'worklet';
          // coast 惯性滑行中重新按下：取消滑行动画，手指从定格位置接管
          cancelAnimation(translateY);
          prevTouchY.value = e.changedTouches[0].y;
          pullStartTranslateY.value = translateY.value;
        },
        onActivate: () => {
          'worklet';
        },
        onTouchesMove: e => {
          'worklet';
          const y = e.changedTouches[0].y;
          const delta = y - prevTouchY.value;
          prevTouchY.value = y;
          // 拖拽门控（全局）：children 内拖拽（SortableGrid 系组件自动写入 dragActiveGate）
          // 进行时不接管下拉——拖拽优先，与 scrollY 滚动位置判定共同构成让位链
          if (delta > 0 && scrollY.value <= 0 && !dragActiveGate.value) {
            GestureStateManager.activate(pullGestureTag.value);
          }
        },
        onUpdate: e => {
          'worklet';
          // 只允许向下（clamp ≥ 0）：向上回拉时 Drawer 回到原位，不让其越过静止位置
          translateY.value = Math.max(
            0,
            pullStartTranslateY.value + e.translationY,
          );
        },
        // v3 hook API：手势结束（END/FAILED/CANCELLED）映射到 onDeactivate（非 onEnd）
        onDeactivate: e => {
          'worklet';
          if (e.canceled) {
            // 系统打断（手势被取消）：手指意图未知，保守直接回弹归位，不 coast
            translateY.value = withTiming(0, PULL_BACK_TIMING);
            return;
          }
          const pulled = translateY.value - pullStartTranslateY.value;
          // 双条件释放判定（速度 / 距离任一成立即关），其余按速度三分：
          // coast → 惯性延续；return → 直接回弹。见 ./pullToClose
          const action = resolvePullReleaseAction(pulled, e.velocityY);
          if (action === 'close') {
            startDismiss();
            return;
          }
          if (action === 'return') {
            translateY.value = withTiming(0, PULL_BACK_TIMING);
            return;
          }
          // coast：按释放速度惯性下滑。clamp 上界 = 本次下拉的距离阈值绝对位置（pulled 为
          // 相对量，阈值判定与 clamp 必须同坐标系）。越阈瞬间 decay 定格于上界且回调
          // finished=true → 无缝接关闭动画（不 停顿→回弹→再关）；速度自然衰减殆尽未越阈
          // → finished=true 且位置 < 上界 → 平滑回弹；被取消/覆盖（re-grab 的
          // cancelAnimation、visible effect 的新动画）→ finished=false → 不动作
          // （同 Spin 依赖的取消语义），不会误触发回弹覆盖关闭。
          const coastLimit =
            pullStartTranslateY.value + PULL_TO_CLOSE_THRESHOLD;
          translateY.value = withDecay(
            {
              velocity: e.velocityY,
              deceleration: COAST_DECELERATION,
              clamp: [0, coastLimit],
            },
            finished => {
              'worklet';
              if (!finished) {
                return;
              }
              if (translateY.value >= coastLimit - 1) {
                // 滑行越阈（定格于 clamp 上界，-1 为浮点比较余量）：从当前位置无缝关闭
                startDismiss();
              } else {
                translateY.value = withTiming(0, PULL_BACK_TIMING);
              }
            },
          );
        },
      };
    }, [
      enabled,
      scrollNativeGesture,
      scrollY,
      translateY,
      pullStartTranslateY,
      prevTouchY,
      pullGestureTag,
      screenHeight,
      animationDuration,
      onDismiss,
    ]),
  );

  // GestureStateManager.activate 需要当前手势的 handlerTag（worklet 内读 sharedValue）
  useEffect(() => {
    pullGestureTag.value = pullToCloseGesture.handlerTag;
  }, [pullToCloseGesture.handlerTag, pullGestureTag]);
  /* eslint-enable react-hooks/immutability */

  return {
    pullToCloseGesture,
    scrollNativeGesture,
    scrollHandler,
    resetScrollY,
  };
}
