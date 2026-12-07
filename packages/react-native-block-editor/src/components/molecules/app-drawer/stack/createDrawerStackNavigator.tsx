/**
 * @author zhengzhu-1m
 * @date 2026-11-17
 * @description StackDrawer 两种外壳共用的动态 Stack 工厂，保留业务 ParamList 与 Screen API。
 * 在 Router 决策处拦截，因此 screen navigation 与容器 ref 都受保护；不修改全局 Stack。
 */
import React, { type ComponentType } from 'react';

import type { ParamListBase } from '@react-navigation/native';
import {
  type StackNavigatorProps,
  createStackNavigator,
} from '@react-navigation/stack';

import {
  drawerStackRouter,
  drawerStackSettledAction,
} from './drawerStackRouter';

export function createDrawerStackNavigator<
  ParamList extends ParamListBase,
  NavigatorID extends string | undefined = string | undefined,
>() {
  const stack = createStackNavigator<ParamList, NavigatorID>();
  // 工厂内部只组合 navigator 的公共 props，边界外仍暴露原库的泛型 Navigator 类型。
  const Navigator = stack.Navigator as ComponentType<StackNavigatorProps>;

  function DrawerStackNavigator({
    screenListeners,
    UNSTABLE_router,
    ...restProps
  }: StackNavigatorProps) {
    const listeners: StackNavigatorProps['screenListeners'] = props => {
      const callerListeners =
        typeof screenListeners === 'function'
          ? screenListeners(props)
          : screenListeners;
      return {
        ...callerListeners,
        transitionEnd: event => {
          if (!event.data.closing && event.target) {
            props.navigation.dispatch(
              drawerStackSettledAction(
                props.navigation.getState().key,
                event.target,
              ),
            );
          }
          callerListeners?.transitionEnd?.(event);
        },
      };
    };

    return (
      <Navigator
        {...restProps}
        screenListeners={listeners}
        UNSTABLE_router={original =>
          drawerStackRouter({ ...original, ...UNSTABLE_router?.(original) })
        }
      />
    );
  }

  return {
    ...stack,
    Navigator: DrawerStackNavigator as typeof stack.Navigator,
  };
}
