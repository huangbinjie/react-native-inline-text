/**
 * @author zhengzhu
 * @date 2026-10-29
 * @description StackDrawer / FullScreenStackDrawer 共享的路由跟踪核心（自 StackDrawer.tsx
 *              原样抽出，行为不变）：`ActiveRoute` 派生、静态值/路由函数统一解析、
 *              activeRoute 状态与重开契约（visible 边沿重置 + popToTop 复位）、返回回调。
 *              两个壳（半屏 AppDrawer / 全屏 FullScreenDrawer）只保留各自的外壳编排，
 *              路由语义在此单源——改重开契约先跑 StackDrawer.test.tsx 契约套件。
 */
import { useMemoizedFn } from 'ahooks';
import { isFunction } from 'es-toolkit';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type NavigationContainerRef,
  type NavigationState,
  StackActions,
} from '@react-navigation/native';

import { drawerStackVisibilityAction } from './drawerStackRouter';

export interface ActiveRoute {
  /** 当前栈顶路由名（Screen name） */
  name: string;
  /** 当前路由参数（调用方按自身 ParamList 断言使用） */
  params?: Record<string, unknown> | undefined;
  /** 栈深度（0 = 根屏） */
  index: number;
  /** index > 0，存在可返回的上级路由 */
  canGoBack: boolean;
}

/**
 * 从 NavigationState 取栈顶 → ActiveRoute（onStateChange / onReady 两处共用）。
 * 空路由（state 无 routes）返回 null，由调用方各自决定保持/忽略。
 */
export function toActiveRoute(state: NavigationState): ActiveRoute | null {
  const index = state.index ?? 0;
  const currentRoute = state.routes[index];
  if (!currentRoute) {
    return null;
  }
  return {
    name: currentRoute.name,
    params: currentRoute.params as Record<string, unknown> | undefined,
    index,
    canGoBack: index > 0,
  };
}

/**
 * 把「静态值或基于当前路由的函数」统一解析为静态值——title/footer/header 等插槽同构，
 * 抽出避免重复的函数式分支判断。（用 es-toolkit `isFunction` 谓词收窄：`typeof` 收窄到
 * `Function` 不可调用，泛型 T 会报 TS2349。）
 */
export function resolveRouteProp<T>(
  value: T | ((route: ActiveRoute | null) => T),
  route: ActiveRoute | null,
): T {
  return isFunction(value) ? value(route) : value;
}

/**
 * 路由跟踪：activeRoute 状态 + 重开契约（方案 B，用户确认）+ 返回回调。
 *
 * 重开契约（方案 B，用户确认）：每次打开恒回根屏，不恢复子页面。渲染期 visible 边沿
 * 先置 activeRoute → null（header/footer 立即按根屏渲染，次级页状态不残留）；
 * destroyOnClose 卸载旧栈 → 新容器从 initialRouteName 挂载、天然回根；容器常驻
 * （destroyOnClose=false，onReady 不会再触发）→ visible 边沿 effect 主动 popToTop
 * 把存活栈弹回根屏。
 */
export function useStackRouteTracking<
  ParamList extends Record<string, object | undefined>,
>({
  visible,
  navRef,
  onActiveRouteChange,
}: {
  /** 抽屉可见性（受控） */
  visible: boolean;
  /** 已解析的 NavigationContainer ref（调用方外部注入优先，否则内部自建） */
  navRef: React.RefObject<NavigationContainerRef<ParamList> | null>;
  /** 路由变化回调（调用方做命令式副作用，如关闭重置 stack 到根屏） */
  onActiveRouteChange?: (route: ActiveRoute) => void;
}): {
  activeRoute: ActiveRoute | null;
  handleStateChange: (state?: NavigationState) => void;
  handleReady: () => void;
  handleBack: () => void;
} {
  const [activeRoute, setActiveRoute] = useState<ActiveRoute | null>(null);
  const lastRouteStateRef = useRef<NavigationState | undefined>(undefined);

  // 重开契约（方案 B，用户确认）：每次打开恒回根屏，不恢复子页面。
  // 渲染期检测 visible 边沿（React 认可的 render-phase state 调整）：false→true 时先置
  // activeRoute → null，动态 header/footer 立即按根屏渲染，上次会话的次级页状态不残留、
  // 返回按钮不误显；关闭动画期间（true→false）保留当前路由，避免收起时 header/footer
  // 先切回首屏。
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setActiveRoute(null);
    }
  }

  // 重开回根屏的栈复位：destroyOnClose（默认 true）在关闭动画结束后卸载旧 Stack，
  // 新容器从 initialRouteName 挂载、天然回根；destroyOnClose=false 时导航容器随抽屉
  // 常驻，重开不会自发触发 onReady/onStateChange → visible 边沿 effect 主动
  // StackActions.popToTop() 把存活栈弹回根屏，随后的 onStateChange 上报根路由并同步
  // activeRoute（已在根屏时 dispatch 无状态变化、不触发回调，此时 activeRoute 已被
  // 上方置 null、与实际根屏一致）。popToTop 触发的 onStateChange 会正常调用
  // onActiveRouteChange（消费方可借此对齐自身状态）；null 置位本身不算导航事件。
  // 能力探测：调用方自管 navigationRef（测试受控假栈）可能没有 getRootState/dispatch。
  useEffect(() => {
    const container = navRef.current;
    const state =
      typeof container?.getRootState === 'function'
        ? container.getRootState()
        : undefined;
    if (state && typeof container?.dispatch === 'function') {
      // 壳不随 body 的关闭冻结而冻结；存活容器关闭时仍拒绝新的打开动作。
      container.dispatch(drawerStackVisibilityAction(visible, state.key));
      if (visible && state.index > 0) {
        container.dispatch(StackActions.popToTop());
      }
    }
  }, [visible, navRef]);

  const handleStateChange = useCallback(
    (state?: NavigationState) => {
      if (!state) {
        return;
      }
      const previous = lastRouteStateRef.current;
      lastRouteStateRef.current = state;
      // Router 的 visibility/settled 只更新内部元数据，不是业务路由变化。
      if (previous?.routes === state.routes && previous.index === state.index) {
        return;
      }
      const nextRoute = toActiveRoute(state);
      if (!nextRoute) {
        return;
      }
      setActiveRoute(nextRoute);
      onActiveRouteChange?.(nextRoute);
    },
    [onActiveRouteChange],
  );

  // 抽屉关闭快照可能保留旧 onReady；稳定回调必须读取最新 visible，不能重新启用隐藏栈。
  const handleReady = useMemoizedFn(() => {
    const container = navRef.current;
    const state = container?.getRootState();
    if (state && typeof container?.dispatch === 'function') {
      container.dispatch(drawerStackVisibilityAction(visible, state.key));
    }
    if (state) handleStateChange(state);
  });

  const handleBack = useCallback(() => {
    navRef.current?.goBack();
  }, [navRef]);

  return { activeRoute, handleStateChange, handleReady, handleBack };
}
