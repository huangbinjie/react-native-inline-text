/**
 * @author zhengzhu-1m
 * @date 2026-11-17
 * @description 抽屉专用纯 Router 扩展：首次打开即时入栈，入场结束前拒绝重复打开。
 * 状态随 navigator 保存，而非闭包/ref；UNSTABLE_router 只初始化一次且要求纯函数。
 */
import type {
  NavigationAction,
  NavigationState,
  PartialState,
} from '@react-navigation/native';
import type { StackNavigatorProps } from '@react-navigation/stack';

export const DRAWER_STACK_ACTION = {
  SET_VISIBLE: 'DRAWER_STACK_SET_VISIBLE',
  OPEN_SETTLED: 'DRAWER_STACK_OPEN_SETTLED',
} as const;

type GuardState = {
  enabled: boolean;
  openingRouteKey?: string;
};

type GuardedState = NavigationState & {
  drawerNavigationGuard?: GuardState;
};

export function drawerStackVisibilityAction(
  visible: boolean,
  target: string,
): NavigationAction {
  return {
    type: DRAWER_STACK_ACTION.SET_VISIBLE,
    target,
    payload: { visible },
  };
}

/** 只接受同一新路由的入场完成，其他路由/退场/旧会话完成事件不能解锁。 */
export function drawerStackSettledAction(
  target: string,
  routeKey: string,
): NavigationAction {
  return {
    type: DRAWER_STACK_ACTION.OPEN_SETTLED,
    target,
    payload: { routeKey },
  };
}

/** 嵌套子屏向本栈冒泡时 source 仍是最内层 key，只放行当前活动后代链。 */
function isActiveSource(
  state: NavigationState | PartialState<NavigationState>,
  source: string,
): boolean {
  const route = state.routes[state.index ?? 0];
  if (!route) return false;
  if (route.key === source) return true;
  return route.state ? isActiveSource(route.state, source) : false;
}

export const drawerStackRouter: NonNullable<
  StackNavigatorProps['UNSTABLE_router']
> = original => ({
  getRehydratedState(partialState, options) {
    const next = original.getRehydratedState(partialState, options);
    const guard = (partialState as GuardedState).drawerNavigationGuard;
    // RESET 可返回 stale partial state；库补全 route keys 时不能丢失关闭门控。
    return guard ? { ...next, drawerNavigationGuard: guard } : next;
  },
  getStateForAction(state, action, options) {
    const guard = (state as GuardedState).drawerNavigationGuard;
    const payload = action.payload as
      | { name?: string; visible?: boolean; routeKey?: string }
      | undefined;
    // 定向到其他 navigator 的动作仍由原 Router 决定是否处理/冒泡。
    if (action.target && action.target !== state.key) {
      return original.getStateForAction(state, action, options);
    }

    if (action.type === DRAWER_STACK_ACTION.SET_VISIBLE) {
      const enabled = payload?.visible === true;
      if (guard?.enabled === enabled) return state;
      return { ...state, drawerNavigationGuard: { enabled } };
    }

    if (action.type === DRAWER_STACK_ACTION.OPEN_SETTLED) {
      if (guard?.openingRouteKey !== payload?.routeKey) return state;
      return {
        ...state,
        drawerNavigationGuard: { enabled: guard?.enabled !== false },
      };
    }

    const opensScreen =
      action.type === 'NAVIGATE' ||
      action.type === 'PUSH' ||
      action.type === 'REPLACE';
    // 未知目标照常交还原 Router，不能吞掉应该冒泡/报告 unhandled 的动作。
    const isLocalOpen =
      opensScreen &&
      typeof payload?.name === 'string' &&
      state.routeNames.includes(payload.name);

    if (isLocalOpen) {
      if (guard?.enabled === false) return state;
      if (action.source && !isActiveSource(state, action.source)) return state;
      if (
        guard?.openingRouteKey &&
        state.routes.some(route => route.key === guard.openingRouteKey)
      ) {
        return state;
      }
    }

    const next = original.getStateForAction(state, action, options);
    if (!next || next === state) return next;

    // Back / pop / reset 不受打开锁阻塞，并撤销被打断的打开事务。
    // 不给退场建立锁：手势返回可能先发 transitionEnd 再 dispatch POP。
    const cancelsOpening =
      action.type === 'GO_BACK' ||
      action.type === 'POP' ||
      action.type === 'POP_TO' ||
      action.type === 'POP_TO_TOP' ||
      action.type === 'RESET';
    if (cancelsOpening) {
      return {
        ...next,
        drawerNavigationGuard: { enabled: guard?.enabled !== false },
      };
    }

    const destination = next.routes[next.index ?? 0];
    if (
      isLocalOpen &&
      destination &&
      !state.routes.some(route => route.key === destination.key)
    ) {
      // 同 key navigate / getId 复用 / 参数更新不一定有转场，不能等不存在的 End。
      return {
        ...next,
        drawerNavigationGuard: {
          enabled: true,
          openingRouteKey: destination.key,
        },
      };
    }
    return next;
  },
});
