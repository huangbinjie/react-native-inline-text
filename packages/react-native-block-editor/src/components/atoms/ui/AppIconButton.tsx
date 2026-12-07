import { useCreation, useMemoizedFn } from 'ahooks';
import { isString } from 'es-toolkit';
import React, { FC, useRef } from 'react';
import {
  type AccessibilityRole,
  type AccessibilityState,
  Animated,
  DimensionValue,
  GestureResponderEvent,
  Insets,
  StyleProp,
  ViewStyle,
} from 'react-native';

import { useScaledSizeOptional } from "../../../hooks/device/useResponsiveState";
import { useAutoLoading } from "../../../hooks/useAutoLoading";
import { colors } from "../../../themes/appTheme";
import { brand, colors as designColors } from "../../../themes/designTheme";

import { Loading } from '../Loading';
import type { ButtonVariant } from './AppButton';
import { AppIconProps } from './AppIcon';
import { AppPressable } from './AppPressable';

const ICON_BUTTON_SIZES = {
  xs: { height: 20, textIcon: 20, containedIcon: 14 },
  sm: { height: 24, textIcon: 24, containedIcon: 16 },
  md: { height: 28, textIcon: 28, containedIcon: 18 },
  lg: { height: 36, textIcon: 36, containedIcon: 24 },
  xl: { height: 46, textIcon: 46, containedIcon: 24 },
} as const;

export type IconButtonSize = keyof typeof ICON_BUTTON_SIZES;

export type { ButtonVariant };

export interface AppIconButtonProps {
  icon: FC<AppIconProps>;
  onPress?: (e: GestureResponderEvent) => Promise<unknown> | unknown;
  disabled?: boolean;
  loading?: boolean;
  size?:
    | IconButtonSize
    | { height: number; textIcon: number; containedIcon: number };
  variant?: ButtonVariant;
  iconColor?: string;
  iconSize?: number;
  containerColor?: string;
  selected?: boolean;
  style?: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  width?: DimensionValue;
  /** 占满宿主宽度（轴向无关）：width '100%' + flexShrink 1，纵向宿主安全（同 AppButton.fullWidth） */
  fullWidth?: boolean;
  autoLoading?: boolean;
  /**
   * 是否按屏幕Tier自动放大按钮整体（容器 + 内部 icon 同步）。
   * 容器 width=height 走 +4/档，icon 走 +2/档（contained icon 与容器留 padding gap）。
   * 方形按钮整体等比放大不变形；调用方无需再手动设 style.width/height 覆盖。
   *
   * @default false
   */
  responsive?: boolean;
  hitSlop?: Insets;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
}

/**
 * 图标按钮
 *
 * size  | 容器 (w×h) | text 图标 | contained 图标
 * ------|-----------|----------|---------------
 * xs    | 20 × 20   | 20       | 14
 * sm    | 24 × 24   | 24       | 16
 * md    | 28 × 28   | 28       | 18   ← 默认
 * lg    | 36 × 36   | 36       | 24
 * xl    | 46 × 46   | 46       | 24
 *
 * text 模式：图标撑满容器（无边框/背景）
 * contained 模式：图标 ≈ 容器 70%，留 padding
 */
export function AppIconButton({
  onPress,
  icon: Icon,
  iconColor,
  iconSize,
  containerColor,
  style,
  width,
  fullWidth,
  size = 'md',
  variant = 'text',
  disabled = false,
  loading = false,
  // selected 仅保留 prop 兼容；自绘版本不再有 paper 的"selected 切换配色"概念
  selected: _selected = false,
  autoLoading = true,
  responsive = false,
  hitSlop,
  testID,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole,
  accessibilityState,
}: AppIconButtonProps) {
  const { run, loading: autoLoadingState } = useAutoLoading(onPress, 200);
  /**
   * 事件边界单飞锁：不能依赖 loading state（state 更新晚于同一原生事件链），也不能用
   * 时间窗。第一次执行尚未 settle 前，后续派发属于同一动作事务；Promise settle 后
   * 立即释放，下一次真实点击无需等待固定时间。
   */
  const pressInFlightRef = useRef(false);
  const internalLoading = autoLoading ? autoLoadingState : false;
  const finalLoadingState = loading || internalLoading;

  // 响应式缩放：
  // - icon 走 +2/档（图标等比放大，与 AppIcon/Typography 同步）
  // - 容器尺寸走 +4/档（方形容器 width=height 同步放大，不变形、不显瘦，仅方形按钮适用该策略；
  //   pill 文字按钮的缩放方案见 HomeHeader/HomeToolbar，走 padding）
  // 无条件调用 hook（React rule of hooks），responsive 通过 enabled 控制。
  const config = isString(size) ? ICON_BUTTON_SIZES[size || 'md'] : size;
  const defaultIconSize =
    variant === 'text' ? config.textIcon : config.containedIcon;
  const scaledHeight = useScaledSizeOptional(
    config.height,
    'iconButton',
    responsive,
  );
  const scaledIcon = useScaledSizeOptional(
    iconSize ?? defaultIconSize,
    'icon',
    responsive,
  );

  const sizeConfig = useCreation(
    () => ({
      height: scaledHeight,
      iconSize: scaledIcon,
    }),
    [scaledHeight, scaledIcon],
  );

  const finalHitSlop =
    hitSlop ??
    (variant === 'text' ? { top: 8, right: 8, bottom: 8, left: 8 } : undefined);
  const finalIconColor = iconColor ?? colors.shades[900];

  const handlePress = useMemoizedFn((e: GestureResponderEvent) => {
    if (finalLoadingState || disabled || pressInFlightRef.current) return;

    const releasePressLock = () => {
      pressInFlightRef.current = false;
    };
    pressInFlightRef.current = true;
    try {
      const result = run(e);
      // .then(release, release) 而非 .finally：后者 reject 时派生 promise 无人 observe，
      // 会产生 unhandled rejection 噪音；fulfill / reject 两态都必须释放单飞锁。
      void Promise.resolve(result).then(releasePressLock, releasePressLock);
      return result;
    } catch (error) {
      releasePressLock();
      throw error;
    }
  });

  const iconElement = finalLoadingState ? (
    <Loading
      size="small"
      color={disabled ? colors.shades.a25 : finalIconColor}
    />
  ) : (
    <Icon
      width={sizeConfig.iconSize}
      height={sizeConfig.iconSize}
      color={disabled ? colors.shades.a25 : finalIconColor}
    />
  );

  // variant → 容器样式映射。统一走 AppPressable（不再用 react-native-paper 的 IconButton）
  // —— paper IconButton 内部 Surface 设了 overflow:'hidden'，会把 hitSlop 扩展区
  // 裁掉；Surface 上的矩形 ripple 状态层又会让圆角外侧露出方角。自绘 AppPressable
  // 既能让 hitSlop 真正生效、又没有 ripple 矩形露出，按下反馈统一走 pressedOpacity。
  const variantStyle: StyleProp<ViewStyle> = (() => {
    if (disabled) {
      // disabled：透明背景，仅图标变灰，避免图标按钮出现灰色圆底。
      return styles.disabled;
    }
    switch (variant) {
      case 'contained':
        return {
          backgroundColor: containerColor || brand.primary,
          borderRadius: sizeConfig.height / 2,
        };
      case 'outlined':
        return {
          backgroundColor: 'transparent',
          borderRadius: sizeConfig.height / 2,
          borderWidth: 1,
          borderColor: designColors.border.default,
        };
      // text / 其它
      default:
        return null;
    }
  })();

  return (
    <AppPressable
      testID={testID}
      onPress={handlePress}
      disabled={disabled || finalLoadingState}
      hitSlop={finalHitSlop}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={accessibilityState}
      style={[
        {
          width: width ?? sizeConfig.height,
          height: sizeConfig.height,
          alignItems: 'center',
          justifyContent: 'center',
          // fullWidth 轴向无关占宽（同 AppButton）：旧 `flex: 1` 在纵向宿主会作用到高度。
          // 置于 width 之后覆盖方块缺省宽；flexShrink 1 让 Row 内多颗/固定宽兄弟正常分摊
          // （RN 默认 flexShrink 0，basis 100% 会横向溢出宿主）
          ...(fullWidth && { width: '100%', flexShrink: 1 }),
        },
        variantStyle,
        style as StyleProp<ViewStyle>,
      ]}
    >
      {iconElement}
    </AppPressable>
  );
}

const styles = {
  disabled: {
    backgroundColor: 'transparent',
    borderRadius: 9999,
  },
} as const;
