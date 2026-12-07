/**
 * 设计稿默认主题（designTheme）独立为 `@/themes/designTheme`，已拆散为直接导出
 * （`colors` / `text` / `border` / `background` / `fill` / `primitive` / `brand` /
 * `status` / `action` / `typography` / `spacing` / `radius` / `sizing`）。
 * 本文件为「应用主题」——整合原 `styles/`（颜色 / 尺寸 / 排版 / 圆角 / 定位 / zIndex /
 * 阴影）的全部导出，并提供扁平应用层常量。**本文件不依赖、不引用**
 * `designTheme`；设计 token 请直接从 `@/themes/designTheme` 取用。
 *
 * --------------------------------------------------------------------------
 * 设计分层（最终 src/themes 仅 designTheme.ts + appTheme.ts 两个文件）：
 *   - designTheme：设计稿 token 单一事实源（颜色 / 字体 / 间距 / 圆角 / 尺寸），对齐 Figma
 *   - appTheme（本文件）：应用消费层
 *       · colors        —— 颜色原子（white/black/red/green/blue/orange/shades…；设计 token 色如 primary/iosBg 已移出，改走 designTheme）
 *       · semantic      —— 本地自定语义色（bgTheme / disabled；设计稿有对应 token 的语义色已归 designTheme）
 *       · sizes         —— 尺寸刻度
 *       · TYPOGRAPHY_*  —— 排版变体常量
 *       · shadows       —— 阴影 / elevation
 *       · zIndex        —— 层级
 *       · absoluteFull  —— 铺满定位
 *
 * 使用约定：
 *   - 应用层便捷常量（colors / semantic / sizes / TYPOGRAPHY_* / shadows …）从 `@/themes/appTheme` 取用
 *   - 原始设计 token（颜色 / 圆角 / 间距 / 字体 / 尺寸 / text / border / background / fill /
 *     primitive / brand / status / action / typography / sizing）统一从 `@/themes/designTheme` 直接取用；
 *     `semantic` 仅保留设计稿无对应 token 的本地色（bgTheme / disabled）
 */
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';

// ============================================================================
// 阴影系统（统一阴影色取自设计稿 primitive/black）
// ============================================================================

/** 阴影色（统一取自设计稿 primitive/black；Figma 导出无独立阴影 token） */
const SHADOW_COLOR = '#000000';

export const shadow: Record<
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | '2xl'
  | 'inner'
  | 'none',
  ViewStyle
> = {
  none: {
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  sm: {
    shadowOpacity: 0.05,
    shadowRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowColor: SHADOW_COLOR,
    elevation: 1,
  },
  md: {
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    shadowColor: SHADOW_COLOR,
    elevation: 2,
  },
  lg: {
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    shadowColor: SHADOW_COLOR,
    elevation: 4,
  },
  xl: {
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    shadowColor: SHADOW_COLOR,
    elevation: 6,
  },
  '2xl': {
    shadowOpacity: 0.15,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 8 },
    shadowColor: SHADOW_COLOR,
    elevation: 8,
  },
  inner: {
    shadowOpacity: 0.1,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: -1 },
    shadowColor: SHADOW_COLOR,
    elevation: 1,
  },
  0: {
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  1: {
    shadowOpacity: 0.05,
    shadowRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowColor: SHADOW_COLOR,
    elevation: 1,
  },
  2: {
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    shadowColor: SHADOW_COLOR,
    elevation: 2,
  },
  3: {
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowColor: SHADOW_COLOR,
    elevation: 3,
  },
  4: {
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowColor: SHADOW_COLOR,
    elevation: 4,
  },
  5: {
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
    shadowColor: SHADOW_COLOR,
    elevation: 5,
  },
  6: {
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    shadowColor: SHADOW_COLOR,
    elevation: 6,
  },
  7: {
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    shadowColor: SHADOW_COLOR,
    elevation: 7,
  },
  8: {
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    shadowColor: SHADOW_COLOR,
    elevation: 8,
  },
  9: {
    shadowOpacity: 0.2,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 9 },
    shadowColor: SHADOW_COLOR,
    elevation: 9,
  },
};

export const shadows = {
  shadow,
} as const;

// Elevation 系统 (兼容旧代码)
type ElevationComponentSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

export const elevation: Record<ElevationComponentSize, ViewStyle> = {
  xs: {
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  sm: {
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  md: {
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  lg: {
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  xl: {
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  xxl: {
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
} as const;

export const elevationWithLevels = {
  ...elevation,
  level1: elevation.xs,
  level2: elevation.sm,
  level3: elevation.md,
  level4: elevation.lg,
  level5: elevation.xl,
} as const;

// ============================================================================
// styles/colors —— 颜色原子 + 语义色
// ============================================================================

// 基础色
export const white = {
  a100: '#FFF',
  a90: 'rgba(255,255,255,.90)',
  a80: 'rgba(255,255,255,.80)',
  a75: 'rgba(255,255,255,.75)',
  a60: 'rgba(255,255,255,.60)',
  a50: 'rgba(255,255,255,.50)',
  a40: 'rgba(255,255,255,.40)',
  a30: 'rgba(255,255,255,.30)',
  a25: 'rgba(255,255,255,.25)',
  a20: 'rgba(255,255,255,.20)',
  a0: 'transparent',
};
export const black = {
  a100: '#000',
  a90: 'rgba(0,0,0,.90)',
  a80: 'rgba(0,0,0,.80)',
  a75: 'rgba(0,0,0,.75)',
  a70: 'rgba(0,0,0,.70)',
  a65: 'rgba(0,0,0,.65)',
  a60: 'rgba(0,0,0,.60)',
  a50: 'rgba(0,0,0,.50)',
  a40: 'rgba(0,0,0,.40)',
  a35: 'rgba(0,0,0,.35)',
  a30: 'rgba(0,0,0,.30)',
  a25: 'rgba(0,0,0,.25)',
  a20: 'rgba(0,0,0,.20)',
  a10: 'rgba(0,0,0,.10)',
  a5: 'rgba(0,0,0,.05)',
  a0: 'transparent',
};
export const red = {
  50: '#FAEAED',
  100: '#FFD9E0',
  200: '#FD929F',
  300: '#FF687A',
  400: '#FF4550',
  500: '#FF253F',
  600: '#F32039',
  700: '#E71D35',
  800: '#D7173A',
  900: '#BF1045',
};
export const green = {
  50: '#EBF5EF',
  100: '#CBE7D5',
  200: '#A3D7B6',
  300: '#88C29C',
  400: '#5EB17B',
  500: '#419D5E',
  600: '#268E46',
  700: '#27813B',
  800: '#15702E',
  900: '#0B5612',
};
export const blue = {
  50: '#EFF7FF',
  100: '#CADCFF',
  200: '#9DB6FF',
  300: '#7495FE',
  400: '#5178F2',
  500: '#285EE7',
  600: '#2356DD',
  700: '#1B4BCF',
  800: '#0A41C3',
  900: '#002BAB',
};
export const orange = {
  50: '#FFF4E0',
  100: '#FFE2B4',
  200: '#FFCE82',
  300: '#FEB84D',
  400: '#FFA825',
  500: '#FF9A00',
  600: '#FB8F00',
  700: '#F67E00',
  800: '#EF6F00',
  900: '#E75403',
};
export const shades = {
  900: black.a100,
  800: '#2D2D33',
  700: '#4A4A4A',
  600: '#5D5D5D',
  500: '#858585',
  400: '#ABABAB',
  300: '#CFCFCF',
  200: '#E1E1E1',
  100: '#F2F2F2',
  a90: black.a90,
  a75: black.a75,
  a50: black.a50,
  a25: black.a25,
  a10: black.a10,
  a5: black.a5,
};

/**
 * 本地自定语义色（设计稿无对应 token，故保留在 appTheme，不作为设计 token 重复定义）。
 * 其余语义色（标题 / 正文 / 主色 / 错误 / 折扣 …）已归属 designTheme，
 * 请直接 `import { text, brand, status, ... } from '@/themes/designTheme'` 取用。
 */
export const semantic = {
  /** 背景 - 主题米色（本地自定，Figma 无对应 token；Manage Units 等米色背景屏） */
  bgTheme: '#F8F6F1',
  /** 语义 - 禁用态（本地自定 #e1e1e1，Figma 拆为 text/disabled 与 fill/disabled；待对齐） */
  disabled: '#e1e1e1',
} as const;

// 辅助色
export const secondary = '#9C27B0';
export const error = red[800];
export const drawerMaterial = '#4D4D4D';

export const colors = {
  secondary,
  error,
  drawerMaterial,
  white,
  black,
  shades,
  green,
  blue,
  red,
  orange,
  transparent: 'transparent',
  semantic,
};

// ============================================================================
// styles/sizes —— 核心尺寸定义
// ============================================================================

export const sizes = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
} as const;

export type ComponentSize = keyof typeof sizes | number;

/** 默认触控区域扩展 */
export const DEFAULT_HIT_SLOP = {
  top: 8,
  bottom: 8,
  left: 8,
  right: 8,
} as const;

// ============================================================================
// styles/typography —— 字体相关原子
// ============================================================================

// 字体粗细 atoms - 标准5档
export const fontWeight = {
  xs: 300,
  sm: 400,
  md: 500,
  lg: 600,
  xl: 700,
  xxl: 900,
} as const;

// 字体大小 atoms - 统一使用 xs, sm, md, lg, xl 命名
export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
};

// 行高 atoms - 统一使用 xs, sm, md, lg, xl 命名
export const lineHeight = {
  xs: 1.2,
  sm: 1.4,
  md: 1.5,
  lg: 1.6,
  xl: 1.8,
};

export interface TypographyVariantConfig {
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
}

export type TypographyVariant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'body1'
  | 'body2'
  | 'body3'
  | 'body4';

export const TYPOGRAPHY_VARIANTS: Record<
  TypographyVariant,
  TypographyVariantConfig
> = {
  h1: { fontSize: 48, fontWeight: fontWeight.xl, lineHeight: lineHeight.sm },
  h2: { fontSize: 32, fontWeight: fontWeight.xl, lineHeight: lineHeight.sm },
  h3: { fontSize: 24, fontWeight: fontWeight.xl, lineHeight: lineHeight.sm },
  h4: { fontSize: 20, fontWeight: fontWeight.xl, lineHeight: lineHeight.sm },
  h5: { fontSize: 18, fontWeight: fontWeight.xl, lineHeight: lineHeight.sm },
  h6: { fontSize: 16, fontWeight: fontWeight.lg, lineHeight: lineHeight.sm },
  body1: { fontSize: 17, fontWeight: fontWeight.md, lineHeight: lineHeight.sm },
  body2: { fontSize: 15, fontWeight: fontWeight.sm, lineHeight: lineHeight.sm },
  body3: { fontSize: 13, fontWeight: fontWeight.sm, lineHeight: lineHeight.sm },
  body4: { fontSize: 11, fontWeight: fontWeight.sm, lineHeight: lineHeight.sm },
} as const;

/**
 * body2 单行实际行高（像素）= fontSize × lineHeight 系数（15 × 1.4 = 21）。
 * 用于把控件与首行文字垂直居中的偏移计算。
 */
export const BODY2_LINE_HEIGHT =
  TYPOGRAPHY_VARIANTS.body2.fontSize * TYPOGRAPHY_VARIANTS.body2.lineHeight;

/**
 * body3 单行实际行高（像素）= fontSize × lineHeight 系数（13 × 1.4 = 18.2）。
 * 用于让「文字行」贴合自身行高（如自定义价格摘要行内 36 高的链接会把整行撑高 9pt/侧）。
 */
export const BODY3_LINE_HEIGHT =
  TYPOGRAPHY_VARIANTS.body3.fontSize * TYPOGRAPHY_VARIANTS.body3.lineHeight;

// ============================================================================
// styles/position —— 位置样式
// ============================================================================

/** 铺满父容器（绝对定位四边为 0）。用于全屏遮罩、抽屉背景层等。 */
export const absoluteFull = StyleSheet.absoluteFill;

// ============================================================================
// styles/zIndex —— 层级
// ============================================================================

export const zIndex = {
  snackbar: 9999,
  drawer: 1000,
};
