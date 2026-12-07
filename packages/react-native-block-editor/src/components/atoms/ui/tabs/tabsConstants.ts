/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description Tabs 的模块级常量（指示器高度/滑动时长与随 variant 的默认配色预设），
 *              从 Tabs.tsx 拆出，行为不变。
 */
import { colors } from "../../../../themes/appTheme";
import { background, brand, text } from "../../../../themes/designTheme";

export const UNDERLINE_INDICATOR_HEIGHT = 3;

/**
 * underline 形态（默认 size）的 tabBar 高度：Tabs.tsx 容器 minHeight 同源取值。
 * 供「撑满一级 tab 栏之下可用视口」的布局计算复用（消费方：PostEmptyState 空态垂直居中）。
 */
export const UNDERLINE_TAB_BAR_HEIGHT = 48;

/**
 * 滑动指示器动画时长（ms）：焦点几何落定后 translateX + width 两条 timing 的 duration。
 * 也是「tab 切换动画」的时长基准——tab 双区渲染容器用它决定重内容何时才放行
 * （`components/templates/tab-content/tabContentReady.ts`），两处必须同源。
 */
export const INDICATOR_SLIDE_DURATION_MS = 220;

// 颜色默认值随 variant（模块级预设，避免每次 render 重算三元）
export const UNDERLINE_DEFAULT_COLORS = {
  active: colors.shades[900],
  inactive: colors.shades[600],
  indicator: brand.primary,
  // underline tabBar 背景由 styles.tabBar（白底）决定，此值不读取，仅为类型与 segmented 对齐
  background: colors.shades[100],
};
export const SEGMENTED_DEFAULT_COLORS = {
  active: text.title,
  inactive: text.secondary,
  indicator: colors.white.a100,
  background: background.secondary,
};
