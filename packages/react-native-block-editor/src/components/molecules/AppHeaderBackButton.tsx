/**
 * @author zhengzhu-1m
 * @date 2026-12-01
 * @description Shared back affordance for navigation and stack drawer headers.
 */
import { type ComponentProps } from 'react';

import { LeftLineIcon } from "../atoms/icons/LeftLineIcon";
import type { AppIconProps } from "../atoms/ui/AppIcon";
import { AppPressable } from "../atoms/ui/AppPressable";

type Props = Pick<
  ComponentProps<typeof AppPressable>,
  'accessibilityLabel' | 'disabled' | 'onPress' | 'style' | 'testID'
> & { iconColor?: string; iconSize?: AppIconProps['size'] };

export function AppHeaderBackButton({
  iconColor,
  iconSize = 'xl',
  ...restProps
}: Props) {
  return (
    <AppPressable
      {...restProps}
      accessibilityRole="button"
      hitSlop={{ left: 12, top: 12, bottom: 12, right: 30 }}
    >
      <LeftLineIcon size={iconSize} color={iconColor} />
    </AppPressable>
  );
}
