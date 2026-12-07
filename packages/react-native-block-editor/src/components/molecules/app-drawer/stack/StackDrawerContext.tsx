import { type ReactNode, createContext, useContext } from 'react';

import { sizes } from "../../../../themes/appTheme";

/**
 * StackDrawer 级下发给子屏的上下文。
 *
 * 顶部间距派生：StackDrawer 把外层 AppDrawer body padding 清零（BODY_NO_PADDING），
 * AppDrawer 原「有标题头 → 内容顶部留 sizes.md、无 → 贴顶」的自动间距随之下放到
 * 各子屏容器（StackScreenContainer）。本 context 让 StackDrawer 把「当前路由是否有
 * 抽屉标题」下传，StackScreenContainer 据此补默认 paddingTop；调用方显式写
 * paddingTop/paddingVertical 时覆盖，不叠加。
 *
 * 缺省 false（无标题 → 贴顶）：容器未挂 StackDrawer 下时行为与旧版一致。
 */

/** Provider value：当前是否有抽屉标题（title 或自定义 header 存在） */
export const StackDrawerHeaderContext = createContext(false);

export function StackDrawerHeaderProvider({
  value,
  children,
}: {
  value: boolean;
  children: ReactNode;
}) {
  return (
    <StackDrawerHeaderContext.Provider value={value}>
      {children}
    </StackDrawerHeaderContext.Provider>
  );
}

/** 当前抽屉是否有标题头（缺省 false，未包 Provider 时贴顶） */
export function useStackDrawerHeaderVisible(): boolean {
  return useContext(StackDrawerHeaderContext);
}

/**
 * 子屏内容横边距（px）：壳级声明、`StackScreenContainer` 消费，与顶部间距派生同模式。
 *
 * 背景（2026-10-29 用户反馈）：`FullScreenDrawer` 走 `ScreenFrame` 内核的
 * `useScreenHorizontalPadding()` 断点边距（iPhone 16 / iPad 竖屏 64 / 横屏自动扩边距
 * 居中封顶 972），而 `FullScreenStackDrawer` 的 Navigator 宿主不应用内核
 * `contentStyle`（BODY_NO_PADDING 同口径），子屏容器此前写死 `sizes.md`——customize
 * 等全屏 stack 抽屉在 iPad 上丢失大屏适配。本 context 让壳把边距策略下传：
 * `FullScreenStackDrawer` 传 `useScreenHorizontalPadding()`（与 FullScreenDrawer 同源）；
 * **`StackDrawer` 不包 Provider**（底部弹层抽屉宽度本就随设备档收敛，与 AppDrawer body
 * 一致的固定 `sizes.md` 即正确形态），hook 缺省回退 `sizes.md`，存量消费方零变化。
 */
export const StackDrawerHorizontalPaddingContext = createContext<
  number | undefined
>(undefined);

export function StackDrawerHorizontalPaddingProvider({
  value,
  children,
}: {
  value: number;
  children: ReactNode;
}) {
  return (
    <StackDrawerHorizontalPaddingContext.Provider value={value}>
      {children}
    </StackDrawerHorizontalPaddingContext.Provider>
  );
}

/** 子屏内容横边距（缺省 sizes.md：未包 Provider 时与旧版固定边距一致） */
export function useStackDrawerHorizontalPadding(): number {
  return useContext(StackDrawerHorizontalPaddingContext) ?? sizes.md;
}
