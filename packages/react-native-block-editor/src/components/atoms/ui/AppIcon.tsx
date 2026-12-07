import { isNumber } from 'es-toolkit';
import React, { FC } from 'react';
import { SvgProps } from 'react-native-svg';

import { useScaledSizeOptional } from "../../../hooks/device/useResponsiveState";
import { ComponentSize } from "../../../themes/appTheme";

export const ICON_SIZES = {
  xs: 14, // use
  sm: 16,
  md: 20, // use
  lg: 24, // use
  xl: 34,
  xxl: 40, // use
} as const;

export interface AppIconProps extends SvgProps {
  size?: ComponentSize;
  /**
   * 是否按屏幕Tier自动放大（compact 选用档，regular +2px，large +4px）。
   * 启用后设计稿档尺寸（`size`）会随屏高从 701/861 断点对应缩放，
   * 调用方无需手算。
   *
   * @default false
   */
  responsive?: boolean;
}

export const AppIcon: FC<AppIconProps & { Icon: FC<SvgProps> }> = ({
  Icon,
  size = 'md',
  responsive = false,
  ...restProps
}) => {
  const baseSize = isNumber(size) ? size : ICON_SIZES[size];
  // 无条件调用 hook（符合 React hooks rule），responsive 通过 enabled 参数控制
  const iconSize = useScaledSizeOptional(baseSize, 'icon', responsive);

  return <Icon width={iconSize} height={iconSize} {...restProps} />;
};
