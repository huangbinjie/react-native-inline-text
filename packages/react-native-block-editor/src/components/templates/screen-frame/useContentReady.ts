import { createContext, useContext } from 'react';

import { useScreenTransitionSettled } from '../useScreenTransitionSettled';

/**
 * 「内容就绪」门控 —— 内聚「延迟渲染」不变量。
 *
 * 抽象出「何时该挂重内容（长列表/大表格）」的信号源，宿主可覆盖：
 * - 屏幕（FlatListScreenContainer）：默认用 react-navigation 的 `transitionEnd`
 *   （`useScreenTransitionSettled`）。
 * - 抽屉（FullScreenDrawer）：用开合动画计时（`useDrawerContentLifecycle` 的
 *   `showDeferredContent`）——经 `gate` 注入。
 *
 * 语义：返回 `true` = 已就绪（重内容可挂载）；`false` = 未就绪（延迟）；
 * 无 navigation context（Portal / 独立容器 / 测试）时不阻塞，按已就绪处理。
 *
 * ⚠️ 两个信号源都必须**无条件调用**（hooks 规则）：`useScreenTransitionSettled` 在无
 * navigation context 时自己返回 null，不需要靠条件调用规避。
 */
export type ContentReadyGate = () => boolean | null;

/**
 * 屏幕 gate 的下发通道：`ScreenFrame` 把已解析的 `contentReady` 经此给到屏内任意深度的
 * 子组件。有了它，重内容不必再靠 `deferredContent` 插槽「被包裹」——摆在哪一层都能继承
 * 本屏入场转场门控（tab 双区渲染容器即按此继承，见 `templates/tab-content/tabContentReady.ts`）。
 * 默认 `true`（无 ScreenFrame：Portal / 抽屉独立容器 / 测试）不阻塞。
 */
export const ScreenContentReadyContext = createContext(true);

/** 读最近 `ScreenFrame` 的 `contentReady`（无则 true）。 */
export function useScreenContentReady(): boolean {
  return useContext(ScreenContentReadyContext);
}

export function useContentReady(gate?: ContentReadyGate): boolean {
  const transitionSettled = useScreenTransitionSettled();
  // gate 优先（抽屉注入动画信号）；未注入时用屏幕的转场信号；null 一律视为已就绪
  const settled = gate ? gate() : transitionSettled;
  return settled !== false;
}
