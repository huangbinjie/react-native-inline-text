import { useCreation, useMemoizedFn } from 'ahooks';
import React, { FC } from 'react';
import {
  type DimensionValue,
  type GestureResponderEvent,
  type StyleProp,
  StyleSheet,
  type TextStyle,
  View,
} from 'react-native';
import { ActivityIndicator, Button } from 'react-native-paper';
import type { ThemeProp } from 'react-native-paper/lib/typescript/types';

import { useAutoLoading } from "../../../hooks/useAutoLoading";
import { colors, sizes } from "../../../themes/appTheme";
import { brand } from "../../../themes/designTheme";
import { colors as designColors } from "../../../themes/designTheme";

import type { AppIconProps } from './AppIcon';
import { ICON_SIZES } from './AppIcon';

// 按钮默认最大宽度（竖屏/平板统一约束，桌面宽屏不会无限拉伸）
export const BUTTON_MAX_WIDTH = undefined;

// 按钮尺寸配置
export const BUTTON_SIZES = {
  xs: { height: 28, fontSize: 12, fontWeight: 600, iconSize: 16 }, // use
  sm: { height: 36, fontSize: 14, fontWeight: 600, iconSize: 22 }, // use
  md: { height: 46, fontSize: 17, fontWeight: 600, iconSize: 23 }, // use
  lg: { height: 56, fontSize: 18, fontWeight: 700, iconSize: 24 }, // use
  xl: { height: 54, fontSize: 20, fontWeight: 700, iconSize: 32 },
} as const;

const BUTTON_LABEL_HORIZONTAL_MARGIN = 16;

export type ButtonSize = keyof typeof BUTTON_SIZES;

export const BUTTON_VARIANTS = {
  contained: 'contained',
  outlined: 'outlined',
  text: 'text',
} as const satisfies Record<string, string>;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;

// 默认 theme（outline 颜色），消费者可通过 theme prop 覆盖
// outlined 默认边框 = 中性灰 shades[200]；需要品牌绿边框时由消费者显式 theme.outline 覆盖
const DEFAULT_BUTTON_THEME: ThemeProp = {
  colors: { outline: designColors.border.default },
};

// tone 预设色（error 红 / warning 橙）
const TONE_COLOR: Record<'error' | 'warning', string> = {
  error: colors.red[600],
  warning: colors.orange[600],
};

// Paper Button 的完整 Props 类型
type PaperButtonProps = React.ComponentProps<typeof Button>;

// AppButton 组件的 props 接口
export interface AppButtonProps extends Omit<
  PaperButtonProps,
  // AppButton 完全替代的 Paper props：
  | 'mode' // AppButton 用 variant 映射到 mode
  | 'onPress' // AppButton 包装 useAutoLoading，接受 async
  | 'icon' // AppButton 用 FC<AppIconProps>，Paper 用 IconSource（类型不兼容）
  | 'children' // AppButton 设为 optional
  | 'loading' // AppButton 自定义 loading overlay，不用 Paper 内置
  | 'labelStyle' // AppButton 用 textStyle 并内部合并到 labelStyle
  | 'color' // Paper v5 已废弃
> {
  // --- 尺寸系统（AppButton 专属） ---
  size?: ButtonSize;
  /**
   * 占满宿主宽度（**轴向无关**）：width '100%' + flexShrink 1。
   * 横向 Row 内与兄弟 fullWidth 按钮等分剩余宽度；纵向 Column 内只撑宽、
   * 不参与主轴（高度）分配——旧实现的 `flex: 1` 主轴随宿主方向漂移，
   * 纵向 auto 高宿主里会作用到高度甚至塌 0 高（三处消费方先后踩坑，见实现处注释）。
   */
  fullWidth?: boolean;
  width?: DimensionValue;
  /** 最大宽度，默认 BUTTON_MAX_WIDTH（400）。设置更大值可放宽限制，传 undefined 关闭约束 */
  maxWidth?: DimensionValue;

  // --- 图标系统（AppButton 专属） ---
  endIcon?: boolean;
  iconSize?: number;
  iconColor?: string;
  icon?: FC<AppIconProps>;

  // --- 加载系统（AppButton 专属） ---
  loadingComponent?: React.ReactNode;
  autoLoading?: boolean;
  loading?: boolean;

  // --- 样式覆盖（AppButton 专属，内部映射到 Paper props） ---
  textStyle?: StyleProp<TextStyle>;
  variant?: ButtonVariant;
  /** 色调预设：default 默认；error 红 / warning 橙（contained→底色+白字；outlined/text→边框+文字着色） */
  tone?: 'default' | 'error' | 'warning';

  // --- 重声明 Paper props（修改默认值/行为） ---
  onPress?: (e: GestureResponderEvent) => Promise<unknown> | unknown;
  children?: React.ReactNode;
}

/**
 * 按钮
 *
 * size  | 高度 | 字号 | 字重 | 图标 | 圆角
 * ------|------|------|------|------|------
 * xs    | 28   | 12   | 600  | 16   | 14
 * sm    | 36   | 14   | 600  | 22   | 18
 * md    | 46   | 17   | 600  | 23   | 23   ← 默认
 * lg    | 46   | 18   | 700  | 23   | 23
 * xl    | 54   | 20   | 700  | 32   | 27
 *
 * contained 模式：填充背景色（默认 brand.primary）
 * outlined 模式：边框色 shades[200]（中性灰），无背景
 * text 模式：无边框/背景
 */
export function AppButton({
  // --- AppButton 专属 props（带默认值） ---
  onPress,
  icon: Icon,
  endIcon,
  iconSize,
  iconColor,
  loadingComponent,
  autoLoading = true,
  size = 'md',
  variant = 'contained',
  tone = 'default',
  fullWidth,
  width,
  maxWidth = BUTTON_MAX_WIDTH,

  // --- 需要转换的样式 props（从 restProps 中取出） ---
  style,
  textStyle,
  contentStyle,
  buttonColor,
  textColor = colors.shades[900],
  disabled = false,
  loading = false,
  children,

  // --- Paper theme（解构以合并默认值） ---
  theme: themeProp,

  // --- 其余全部透传给 Paper Button ---
  ...restProps
}: AppButtonProps) {
  const { run, loading: autoLoadingState } = useAutoLoading(onPress, 200);
  const internalLoading = autoLoading ? autoLoadingState : false;
  const finalLoadingState = loading || internalLoading;

  const sizeConfig = useCreation(() => {
    const config = BUTTON_SIZES[size || 'md'];
    // outlined 变体有 1px 边框（上下共 2px，RNP MD3），内部高度减 2 补偿，使总高与其他 variant 一致
    const borderOffset = variant === 'outlined' ? 2 : 0;
    // 调用方可经 style.height 指定「总高」（如 footer 主按钮 48 / 批量 Action 40）：
    // 内容高度随之 = 总高 - 边框，label 行高/圆角才与真实高度匹配，否则 label 固定为
    // size 高度导致内容在按钮内偏上（endIcon 场景尤其明显）。
    const flatStyle = StyleSheet.flatten(style);
    const styleHeight =
      flatStyle && typeof flatStyle === 'object' && 'height' in flatStyle
        ? flatStyle.height
        : undefined;
    const totalHeight =
      typeof styleHeight === 'number' ? styleHeight : config.height;
    const height = totalHeight - borderOffset;
    return {
      height,
      borderRadius: height / 2,
      fontSize: config.fontSize,
      fontWeight: config.fontWeight,
      iconSize: iconSize ?? config.iconSize ?? ICON_SIZES[size] ?? 24,
    };
  }, [size, iconSize, variant, style]);

  const isContained = variant === 'contained';
  // tone 预设：contained→底色+白字；outlined/text→边框+文字着色
  const toneColor = tone !== 'default' ? TONE_COLOR[tone] : undefined;
  const hasTone = toneColor !== undefined;
  const isContainedTone = hasTone && isContained;
  const isOutlinedTone = hasTone && !isContained;
  const resolvedButtonColor = (() => {
    if (!isContained) return buttonColor;
    if (isContainedTone) return toneColor;
    return buttonColor ?? brand.primary;
  })();
  const resolvedTextColor = (() => {
    if (isContainedTone) return colors.white.a100;
    if (isOutlinedTone) return toneColor;
    return textColor;
  })();
  const activeButtonColor = disabled ? colors.shades.a5 : resolvedButtonColor;

  // loading 是 disable 的成因之一（loading 期间不可交互），而非独立的样式状态：
  // disabled 是样式层唯一判断源——loading 经它传导，样式上 disabled 优先于 tone 着色
  const finalDisabled = disabled || finalLoadingState;

  const handlePress = useMemoizedFn((e: GestureResponderEvent) => {
    if (finalDisabled) return;
    return run(e);
  });

  const iconFlexDirection = endIcon ? 'row-reverse' : 'row';

  return (
    <View
      style={[
        {
          ...(width !== undefined && { width }),
          // fullWidth = 轴向无关的「占满宿主宽度」：width '100%' + flexShrink 1。
          // - 横向 Row：basis=100% 超出宿主的部分由 flexShrink 均摊 → 多颗 fullWidth 等分
          //   剩余宽度（与旧 flex:1 视觉等价，含 gap；单颗 = 占满剩余宽）。
          // - 纵向 Column：只撑宽、不参与主轴（高度）分配 → auto 高宿主不再塌 0 高。
          //   旧实现的 `flex: 1` 主轴随宿主方向漂移：纵向宿主里作用到**高度**，塌不塌还取决于
          //   宿主链高度是否确定（高度不确定时百分比 basis 回退按内容算、反而显示）——
          //   同一写法时好时坏，ConfirmDrawer footer 槽 / GuestEntryActions /
          //   Waitlist footer（2026-10-27 实测塌 0 高）三处先后踩坑。
          // ⚠️ flexShrink:1 必须带：RN 默认 flexShrink 0，双按钮各 basis 100% 会横向溢出宿主。
          ...(fullWidth && { width: '100%', flexShrink: 1 }),
          ...(maxWidth !== undefined && { maxWidth }),
        },
        { position: 'relative' },
      ]}
    >
      <Button
        {...restProps}
        mode={variant}
        onPress={handlePress}
        disabled={finalDisabled}
        icon={
          Icon
            ? ({ color }) => (
                <Icon
                  size={sizeConfig.iconSize}
                  color={disabled ? colors.shades.a25 : (iconColor ?? color)}
                  style={finalLoadingState ? { opacity: 0 } : undefined}
                />
              )
            : undefined
        }
        theme={
          themeProp
            ? {
                colors: { ...DEFAULT_BUTTON_THEME.colors, ...themeProp.colors },
              }
            : DEFAULT_BUTTON_THEME
        }
        style={[
          {
            borderRadius: sizeConfig.borderRadius,
            // disabled 最高优先（对齐 textColor/iconColor/buttonColor 的既有惯例）：
            // 不注入 tone 覆盖，回退 Paper 默认禁用边框（surfaceDisabled），
            // 与相邻普通 outlined 禁用按钮视觉一致。loading 经 finalDisabled 传导
            // （函数式抽屉确认按钮请求期间 autoLoading → disabled → 禁用边框）
            ...(isOutlinedTone &&
              !finalDisabled && {
                backgroundColor: colors.white.a100,
                borderColor: toneColor,
              }),
          },
          fullWidth && { alignSelf: 'stretch' },
          style,
        ]}
        labelStyle={[
          {
            fontSize: sizeConfig.fontSize,
            fontWeight: sizeConfig.fontWeight,
            height: sizeConfig.height,
            lineHeight: sizeConfig.height,
            marginHorizontal: BUTTON_LABEL_HORIZONTAL_MARGIN,
          },
          { marginVertical: 0 },
          finalLoadingState ? { opacity: 0 } : { opacity: 1 },
          textStyle,
        ]}
        contentStyle={[
          {
            flexDirection: Icon ? iconFlexDirection : undefined,
            // Paper MD3 text icon 自带 -8 内侧 margin，与 label 的 16 抵消后已有 8pt。
            // 再叠 gap 会变 16pt；contained/outlined 则是 -16，仍需额外 8pt。
            gap: Icon && variant === BUTTON_VARIANTS.text ? 0 : sizes.sm,
          },
          contentStyle,
        ]}
        buttonColor={
          resolvedButtonColor !== undefined ? activeButtonColor : undefined
        }
        textColor={disabled ? colors.shades.a25 : resolvedTextColor}
      >
        {children}
      </Button>
      {finalLoadingState ? (
        <View style={styles.loading}>
          {loadingComponent || (
            <ActivityIndicator
              animating
              size={sizeConfig.fontSize}
              color={colors.shades[900]}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    position: 'absolute',
    inset: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
