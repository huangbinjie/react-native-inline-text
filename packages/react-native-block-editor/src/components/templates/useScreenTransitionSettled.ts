/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 屏幕切换动画结束信号（`@react-navigation/stack` 的 `transitionEnd` 事件），
 *              供 ScreenContainer 的「重内容延迟挂载」使用。
 *
 *              语义（对照 @react-navigation/stack 的实现确认）：
 *              - `transitionEnd` 由 CardContainer 触发、`StackView.handleTransitionEnd` 以
 *                `target: route.key` **定向** emit —— 只有该 route 自己的 listener 会收到，
 *                不是全局广播，所以新 push 的那屏拿到的就是「本屏入场结束」。
 *              - **无动画时同样会触发**：`Card.js` 里 `animated === false` 直接走 `onFinish()`，
 *                因此 `animation: 'none'` 的屏不会卡在「永远不 ready」。
 *              - `closing === false` 是入场结束（pop 返回时的 `closing === true` 要忽略，
 *                否则返回上一屏会误把它的重内容当成「刚切换完成」）。
 *
 *              ⚠️ 事件是**一次性**的：订阅之前发生的事件不会重放。因此本 hook 不能只靠
 *              `transitionEnd`——**晚挂载**的容器（如 `EventManageLandingContent` 先渲染
 *              `<Loading fullScreen />`、数据到达后才换上真正的屏）挂载时该事件早已发生，
 *              只等事件会让重内容**永远不挂载**（实测探针确认）。故补 `transitionStart`
 *              观察作为兜底，见下。
 *
 *              ⚠️ 拿 navigation 用 `useContext(NavigationContext)` 而非 `useNavigation()`：
 *              后者在没有 provider 时**抛错**，而 ScreenContainer 会被 Portal（抽屉）与
 *              StackDrawer 的独立 NavigationContainer 等场景复用；无 navigation 时本 hook
 *              返回 null，由调用方决定回退。
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { NavigationContext } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

// 部分测试对 @react-navigation/native 的桩件只 mock useNavigation、不导出
// NavigationContext（真实运行环境恒有）；兜底一个永不命中的空 context，
// 语义即下方既有的「无 navigation context → 返回 null 不阻塞」，行为不变。
const NavigationContextWithFallback =
  NavigationContext ??
  createContext<
    StackNavigationProp<Record<string, object | undefined>> | undefined
  >(undefined);

/**
 * 「本屏是否正在转场」的探测窗口（ms）：挂载后在这个窗口内没看到 `transitionStart`，
 * 就认为转场早已结束（事件被错过），立即放开、不再等 `transitionEnd`。
 *
 * 取值只需覆盖「同一提交里 Card 挂载 → 其 setTimeout(0) 触发 transitionStart」这一间隙
 * （1~2 帧）。它不是转场时长（iOS 是 spring、无固定时长，不能拿时长兜底），只是
 * 「start 该来却没来」的判定窗口——取大一点更稳，代价仅是晚挂载屏多吃这么久的空窗。
 */
const TRANSITION_START_GRACE_MS = 50;

/**
 * 本屏「入场切换动画是否已结束」。
 *
 * @returns `true` = 已结束（含「转场事件被错过」的晚挂载场景）；
 *          `false` = 转场进行中，调用方应延迟挂载重内容。
 *          `null` = 当前没有 navigation context（Portal / 独立容器 / 未包 Provider），
 *                   调用方应视为不阻塞。
 */
export function useScreenTransitionSettled(): boolean | null {
  // NavigationContext 的静态类型是 NavigationProp<ParamListBase>（不含 stack 事件映射），
  // 断言成 StackNavigationProp 才能拿到 transitionStart/End 的事件与 data 类型。
  // 运行期等价：这两个事件本就由 @react-navigation/stack 发出（见文件头）。
  const navigation = useContext(NavigationContextWithFallback) as
    | StackNavigationProp<Record<string, object | undefined>>
    | undefined;
  // 有 navigation 时初始 false：等本屏入场结束才放开
  const [settled, setSettled] = useState(false);
  // 是否观察到「本屏有转场在进行」——用于区分「转场中」与「转场早已结束（事件被错过）」
  const sawTransitionStartRef = useRef(false);

  useEffect(() => {
    if (!navigation) {
      return;
    }
    const unsubscribeStart = navigation.addListener(
      'transitionStart',
      event => {
        // 只认入场：pop 关闭本屏时的 closing=true 不算「本屏有转场在进行」
        if (!event.data?.closing) {
          sawTransitionStartRef.current = true;
        }
      },
    );
    const unsubscribeEnd = navigation.addListener('transitionEnd', event => {
      // 只认入场：pop 返回上一屏时的 closing=true 不能放开本屏
      if (!event.data?.closing) {
        setSettled(true);
      }
    });
    return () => {
      unsubscribeStart();
      unsubscribeEnd();
    };
  }, [navigation]);

  // 兜底：窗口内没看到 transitionStart → 转场早已结束（晚挂载），直接放开。
  // 正常挂载时 transitionStart 会在这个窗口内先到，sawTransitionStartRef 置位 → 本 effect
  // 的定时器不放开，转为等 transitionEnd（精确信号）。
  useEffect(() => {
    if (!navigation) {
      return;
    }
    const timer = setTimeout(() => {
      if (!sawTransitionStartRef.current) {
        setSettled(true);
      }
    }, TRANSITION_START_GRACE_MS);
    return () => clearTimeout(timer);
  }, [navigation]);

  return navigation ? settled : null;
}
