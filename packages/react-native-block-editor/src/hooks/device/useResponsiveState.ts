/**
 * @author zhengzhu
 * @date 2026-10-29
 * @description 响应式公开 API **唯一文件**（2026-10-29 合并原 `useResponsiveTier.ts`，
 *              消灭一行套娃 hook）：档位与布尔派生一次读齐（`useResponsiveState`）、
 *              累加步长缩放（`useScaledSize` / `useScaledSizeOptional`）、每档绝对值
 *              查表（`useResponsiveTierValue`）、非 hook 场景读常量
 *              （`getCurrentResponsiveTier`）。
 *
 *              全文件**只有一处**引擎绑定——`useResponsiveState` 内的
 *              `useResponsiveStoreValue(responsiveTierAtom)`；其余全为模块加载时
 *              预计算的常量表与纯下标访问。引擎（`./responsiveStore.ts`）保证：
 *              启动算一次、`Dimensions` change 且**档位翻转**才通知（同档宽度变化 /
 *              旋转动画中间值 / 纯高度变化零波及）。
 *
 *              tier → 布尔派生由纯函数 `resolveResponsiveState` 单源给出（三档封闭
 *              枚举全量预计算快照表，同档恒同引用）；消费方测试的 jest.mock factory
 *              直接复用它构造 mock 快照（`useResponsiveState: () =>
 *              resolveResponsiveState(mockTier)`），mock 档位变量与逐用例赋值原样保留。
 *
 *              调用点禁止再各自写 `useResponsiveTier()` 与 `RESPONSIVE_TIER.*` 的
 *              布尔比较（原 `useIsWideLayout` / `useIsCompactScreen` 两口已于同日
 *              并入本 hook）。
 */
import {
  RESPONSIVE_STEPS,
  RESPONSIVE_TIER,
  RESPONSIVE_TIERS,
  type ResponsiveCategory,
  type ResponsiveTier,
  type ResponsiveTierValues,
} from "../../constants/responsive";
import { getAtomValue } from "../../store";

import { responsiveTierAtom, useResponsiveStoreValue } from './responsiveStore';

export { resolveResponsiveTier } from "../../constants/responsive";
export { responsiveTierAtom } from './responsiveStore';

/** 响应式状态快照：tier 与其布尔派生（同一常量一次算好，调用点只读）。 */
export interface ResponsiveState {
  /** 当前档位（small / medium / large，按渲染宽度判定） */
  readonly tier: ResponsiveTier;
  /** 紧凑小屏（small：普通 iPhone / Duo 折叠 / 窄窗口） */
  readonly isCompactScreen: boolean;
  /** 宽档布局（medium+：Duo 展开 / iPad / 宽窗口） */
  readonly isWideLayout: boolean;
}

/** 三档快照表：封闭枚举全量预计算（模块加载一次），同档位恒同一引用。 */
const RESPONSIVE_STATES: Record<ResponsiveTier, ResponsiveState> = {
  [RESPONSIVE_TIER.SMALL]: {
    tier: RESPONSIVE_TIER.SMALL,
    isCompactScreen: true,
    isWideLayout: false,
  },
  [RESPONSIVE_TIER.MEDIUM]: {
    tier: RESPONSIVE_TIER.MEDIUM,
    isCompactScreen: false,
    isWideLayout: true,
  },
  [RESPONSIVE_TIER.LARGE]: {
    tier: RESPONSIVE_TIER.LARGE,
    isCompactScreen: false,
    isWideLayout: true,
  },
};

/**
 * tier → 布尔派生快照（纯函数，无 hook）：`useResponsiveState` 的取值出口，
 * 也是测试 factory 构造 mock 快照的单一来源（勿在测试里手拼三字段对象）。
 */
export function resolveResponsiveState(tier: ResponsiveTier): ResponsiveState {
  return RESPONSIVE_STATES[tier];
}

/**
 * 当前响应式状态（tier + 布尔派生）——**响应式消费的唯一 hook 出口**。
 *
 * 渲染期仅一次引擎读取 + 一次预计算表下标访问（零计算、零分配，同档恒同引用）；
 * 档位翻转时 re-render。组件顶层无条件调用；非 hook 场景（useMemo 内 / 普通函数）
 * 用 `getCurrentResponsiveTier()`；若需「是否启用响应」的可选语义，
 * 用 `useScaledSizeOptional`。
 */
export function useResponsiveState(): ResponsiveState {
  return RESPONSIVE_STATES[useResponsiveStoreValue(responsiveTierAtom)];
}

/** 当前 Tier 常量快照（非 hook 场景读取：普通函数 / `useMemo` 内 / 命令式代码）。 */
export function getCurrentResponsiveTier(): ResponsiveTier {
  return getAtomValue(responsiveTierAtom);
}

/** Tier → 数组下标（small=0 / medium=1 / large=2）。 */
const tierIndex = (tier: ResponsiveTier): number =>
  RESPONSIVE_TIERS.indexOf(tier);

/**
 * 按组件类别把设计稿 base 值缩放到当前屏幕Tier。
 *
 * @param base       设计稿档（small，最小档）的像素值
 * @param category   缩放类别（typography / icon / iconButton / pillButton）
 * @returns          当前Tier下的最终像素值
 *
 * 例：`useScaledSize(20, 'icon')` → small=20 / medium=22 / large=24
 *
 * 注意：此 hook 内部始终无条件调用 `useResponsiveState`，
 * 不应在条件分支中调用。若需"是否启用响应"的可选语义，用 `useScaledSizeOptional`。
 */
export function useScaledSize(
  base: number,
  category: ResponsiveCategory,
): number {
  const { tier } = useResponsiveState();
  return base + RESPONSIVE_STEPS[category][tierIndex(tier)];
}

/**
 * 可选响应式缩放：`enabled=false` 时直接返回 base（不引发任何额外行为），
 * 供基础组件的 `responsive?: boolean` prop 无条件调用 hook。
 */
export function useScaledSizeOptional(
  base: number,
  category: ResponsiveCategory,
  enabled: boolean,
): number {
  const scaled = useScaledSize(base, category);
  return enabled ? scaled : base;
}

/**
 * 档位→值查表（每档一个**绝对值**，与 `useScaledSize` 的累加步长相分工：
 * 网格列数、断点宽这类「每档独立取值」用它，映射表类型 =
 * `ResponsiveTierValues<T>`）。档位翻转才 re-render，渲染期仅一次下标访问；
 * 映射表建议提为模块级常量（与测试共用单一来源），禁止调用点内联重复。
 *
 * 例：`useResponsiveTierValue(GRID_COLUMNS)`，`GRID_COLUMNS = { small: 3,
 * medium: 4, large: 5 }`。
 */
export function useResponsiveTierValue<T>(values: ResponsiveTierValues<T>): T {
  return values[useResponsiveState().tier];
}
