/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Toolbar buttons shared by the default text controls.
 *
 * ## 文件组织
 * - toolbarStyles.ts: presentation styles.
 */
import React, { type FC, createContext, useContext } from 'react';
import { View } from 'react-native';
import type { SvgProps } from 'react-native-svg';

import { AppIcon } from "../../../atoms/ui/AppIcon";
import { AppPressable } from "../../../atoms/ui/AppPressable";
import { Typography } from "../../../atoms/ui/Typography";
import TextColorIcon from "../../editor/TextColorIcon";
import { isDefaultTextColor } from "../../editor/utils/colors";
import { colors } from "../../../../themes/appTheme";

import { styles } from './toolbarStyles';

interface ToolbarIconButtonProps {
  active?: boolean;
  accessibilityLabel: string;
  disabled?: boolean;
  Icon: FC<SvgProps>;
  mode: 'inline' | 'accessory';
  onPress: () => void;
  withCircle?: boolean;
}

interface ToolbarPillButtonProps {
  active?: boolean;
  accessibilityLabel: string;
  disabled?: boolean;
  label: string;
  mode: 'inline' | 'accessory';
  onPress: () => void;
  prominent?: boolean;
}

const ICON_SIZE_LG = 24;
export const ToolbarDarkContext = createContext(false);

const lightForeground = {
  normal: colors.shades[900],
  active: colors.blue[700],
  disabled: colors.shades[400],
};
const darkForeground = {
  normal: colors.white.a100,
  active: colors.blue[200],
  disabled: colors.white.a50,
};

type ForegroundTone = keyof typeof lightForeground;

function resolveForegroundTone(
  active: boolean,
  disabled: boolean,
): ForegroundTone {
  if (disabled) return 'disabled';
  if (active) return 'active';
  return 'normal';
}

export function ToolbarPillButton({
  active = false,
  accessibilityLabel,
  disabled = false,
  label,
  mode,
  onPress,
  prominent = false,
}: ToolbarPillButtonProps) {
  const isAccessory = mode === 'accessory';
  const dark = useContext(ToolbarDarkContext);
  const foreground = dark ? darkForeground : lightForeground;

  return (
    <AppPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        isAccessory ? styles.accessoryButton : styles.inlineButton,
        prominent ? styles.prominentButton : null,
        prominent && dark ? styles.darkProminentButton : null,
        active ? (dark ? styles.darkButtonActive : styles.buttonActive) : null,
      ]}
    >
      <Typography
        align="center"
        color={foreground[resolveForegroundTone(active, disabled)]}
        lineHeight={20 / 15}
        style={[
          isAccessory ? styles.accessoryButtonLabel : styles.inlineButtonLabel,
          prominent ? styles.prominentButtonLabel : null,
        ]}
        variant="body3"
        weight={active ? 700 : 500}
      >
        {label}
      </Typography>
    </AppPressable>
  );
}

export function ToolbarIconButton({
  active = false,
  accessibilityLabel,
  disabled = false,
  Icon,
  mode,
  onPress,
  withCircle = false,
}: ToolbarIconButtonProps) {
  const dark = useContext(ToolbarDarkContext);
  const foreground = dark && !withCircle ? darkForeground : lightForeground;
  // disabled 时 tile 仍保留 active 外观（蓝边框 + 浅蓝底）
  // 反映「该样式在段落级已生效」的语义, 但 icon 走 tertiary 文字色, onPress 不触发。
  // 与 Format 抽屉 EditorTypographyDrawer 的 Bold tile disabled 视觉/语义对齐。
  return (
    <AppPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        mode === 'accessory' ? styles.accessoryButton : styles.inlineButton,
        active ? (dark ? styles.darkButtonActive : styles.buttonActive) : null,
      ]}
    >
      <View style={withCircle ? styles.iconCircle : null}>
        <AppIcon
          Icon={Icon}
          color={foreground[resolveForegroundTone(active, disabled)]}
          size="lg"
        />
      </View>
    </AppPressable>
  );
}

export function ToolbarDivider() {
  const dark = useContext(ToolbarDarkContext);
  return <View style={[styles.divider, dark ? styles.darkDivider : null]} />;
}

interface ColorIconButtonProps {
  accessibilityLabel: string;
  active?: boolean;
  color?: string;
  disabled?: boolean;
  mode: 'inline' | 'accessory';
  onPress: () => void;
}

export function ColorIconButton({
  accessibilityLabel,
  active = false,
  color,
  disabled = false,
  mode,
  onPress,
}: ColorIconButtonProps) {
  const dark = useContext(ToolbarDarkContext);
  // 用户实际选中的颜色：把"等价于默认文本色"归一为未设色，
  // 与 isColorActive 在父组件的判定保持一致。
  const effectiveColor =
    color && !isDefaultTextColor(color)
      ? color
      : dark
        ? darkForeground.normal
        : undefined;

  return (
    <AppPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        mode === 'accessory' ? styles.accessoryButton : styles.inlineButton,
        active ? (dark ? styles.darkButtonActive : styles.buttonActive) : null,
      ]}
    >
      <TextColorIcon
        color={effectiveColor}
        disabled={disabled}
        disabledColor={dark ? darkForeground.disabled : undefined}
        size={ICON_SIZE_LG}
      />
    </AppPressable>
  );
}
