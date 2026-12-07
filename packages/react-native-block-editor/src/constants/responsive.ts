/**
 * 响应式尺寸缩放常量（单一来源）。
 *
 * 设计稿档（Tier=small，最小档）= 设计稿原值；更高Tier 在原值基础上按 RESPONSIVE_STEPS 累加。
 * 各类组件使用独立步长，避免视觉失衡（按钮高度增长通常比 icon/字号快一点，含 padding 补偿）。
 *
 * 消费方：`useResponsiveState` / `useScaledSize`（`src/hooks/device/useResponsiveState.ts`）。
 * 基础组件（AppIcon / Typography / AppIconButton）通过 `responsive?: boolean` prop 一键启用，
 * 自动读这里对应类别的步长。严禁调用点自己算步长。
 */

/**
 * 屏宽三档断点（px）。判定轴 = **当前渲染宽度**（`Dimensions` window width），
 * 与设备类型（iPhone / iPad）解耦，适配 iPhone Duo。重判时机由
 * `useResponsiveState` 的 Tier 常量 atom 收口（启动解析一次，旋转 / 分屏 /
 * 折叠等 Dimensions change 且档位翻转才覆盖，见 `src/hooks/device/useResponsiveState.ts`）：
 *
 * | 档位   | 渲染宽度      | 典型场景                                  |
 * | ------ | ------------- | ----------------------------------------- |
 * | small  | ≤ 466         | 普通 iPhone、Duo 折叠                     |
 * | medium | 467 – 1132    | Duo 展开、iPad 纵屏、部分横屏/分屏        |
 * | large  | ≥ 1133        | iPad mini 横屏及更大的 iPad 横屏          |
 */
export const SCREEN_TIER_BREAKPOINT = {
  /** small 档上限（含）：width ≤ 466 */
  smallMax: 466,
  /** large 档下限（含）：width ≥ 1133 */
  largeMin: 1133,
} as const;

/** 三档屏幕分组枚举常量（消费方一律 `RESPONSIVE_TIER.SMALL` 等，禁止裸字符串比较）。 */
export const RESPONSIVE_TIER = {
  /** ≤ 466：普通 iPhone、Duo 折叠 */
  SMALL: 'small',
  /** 467 – 1132：Duo 展开、iPad 纵屏、部分横屏/分屏 */
  MEDIUM: 'medium',
  /** ≥ 1133：iPad mini 横屏及更大的 iPad 横屏 */
  LARGE: 'large',
} as const;

/** 三档屏幕分组类型，由 `RESPONSIVE_TIER` 派生（由低到高）。 */
export type ResponsiveTier =
  (typeof RESPONSIVE_TIER)[keyof typeof RESPONSIVE_TIER];

/** 三档屏幕分组数组，由低到高（`useScaledSize` 的步长下标轴）。 */
export const RESPONSIVE_TIERS: readonly ResponsiveTier[] = [
  RESPONSIVE_TIER.SMALL,
  RESPONSIVE_TIER.MEDIUM,
  RESPONSIVE_TIER.LARGE,
] as const;

/**
 * 档位→值映射表（每档一个**绝对值**，三档必须齐全由 Record 锁定）。
 * 与 RESPONSIVE_STEPS 的分工：累加步长（base + 每档偏移）走 RESPONSIVE_STEPS +
 * `useScaledSize`；每档独立取值（网格列数、断点宽等）用本类型 + hook
 * `useResponsiveTierValue`（`src/hooks/device/useResponsiveState.ts`）统一查表，
 * 调用点不再各自写 `resolveXxx(tier)` 订阅与派生。
 */
export type ResponsiveTierValues<T> = Record<ResponsiveTier, T>;

/**
 * 按渲染宽度解析响应Tier（纯派生函数，便于测试与非组件场景复用）。
 *
 * 判定轴 = **当前渲染宽度**（`Dimensions` window width，旋转 / 分屏 /
 * Duo 折叠展开时变化），与设备类型解耦——iPhone / iPad 不再各自成档：
 * - small  ≤ 466：普通 iPhone、Duo 折叠
 * - medium 467 – 1132：Duo 展开、iPad 纵屏、部分横屏/分屏
 * - large  ≥ 1133：iPad mini 横屏及更大的 iPad 横屏
 *
 * 与断点常量同居本文件（判定逻辑与判定轴不许分离）；响应式特征的计算时机
 * （启动算一次、档位翻转才通知）由 `src/hooks/device/responsiveStore.ts`
 * 统一引擎承载，本函数只做无状态解析。
 */
export function resolveResponsiveTier(width: number): ResponsiveTier {
  if (width <= SCREEN_TIER_BREAKPOINT.smallMax) return RESPONSIVE_TIER.SMALL;
  if (width < SCREEN_TIER_BREAKPOINT.largeMin) return RESPONSIVE_TIER.MEDIUM;
  return RESPONSIVE_TIER.LARGE;
}

/**
 * 缩放步长：每个 key 对应一个组件类别，数组下标 = Tier 序号（small/medium/large）。
 * 第 0 项恒为 0（设计稿原值不偏移）。
 */
export const RESPONSIVE_STEPS = {
  /** 字号：每档 +2，对齐用户既定要求。 */
  typography: [0, 2, 4],
  /** 单个 icon：每档 +2，与 typography 同步，保证 icon/文字配比稳定。 */
  icon: [0, 2, 4],
  /**
   * 按钮容器尺寸（height / width）：每档 +4。
   * 上轮 HomeHeader scanPill 已采用 44/48/52 = +4/档，保持一致。
   * 注意：单纯调高度会让按钮显「瘦」，因此 HomeHeader 的 pill 按钮已改为
   * 改用 `padding` 类别（上下左右 padding 同步缩放），此类别当前仅 AppIconButton 等
   * 固定容器尺寸场景使用。
   */
  iconButton: [0, 4, 8],
  /** 自定义 pill 按钮（Home scan/menu/Refresh/Settings）：每档 +4。 */
  pillButton: [0, 4, 8],
  /**
   * padding（按钮内边距等比缩放）：每档 +2，与 icon/typography 同步。
   * 上下左右同时缩放，按钮整体变大、比例协调，避免「瘦长」。
   */
  padding: [0, 2, 4],
} as const;

export type ResponsiveCategory = keyof typeof RESPONSIVE_STEPS;
