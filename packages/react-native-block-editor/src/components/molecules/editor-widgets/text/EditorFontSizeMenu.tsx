/**
 * @author 黄斌杰
 * @date 2026-11-13
 * @description Format drawer custom font-size dropdown.
 */
import React from "react";
import { StyleSheet } from "react-native";

import ArrowDownLineSvg from "../../../../assets/svgs/icons/arrow/down_small_fill.svg";
import { AppIcon } from "../../../atoms/ui/AppIcon";
import { AppPressable } from "../../../atoms/ui/AppPressable";
import { Typography } from "../../../atoms/ui/Typography";
import { DropdownMenu } from "../../dropdown-menu/DropdownMenu";
import { colors, fontWeight } from "../../../../themes/appTheme";
import { NativeBlurView } from "../../../../utils/bridges/blurView";

import { styles } from "./typographyDrawerStyles";

// 对齐 web FontSizeDropDown 的固定候选：
// katana-web/apps/web-common/components-ui/lexical/plugin/toolbar/controls/fontSize/constants/FontSizeOptions.ts
const FONT_SIZE_OPTIONS: readonly number[] = [
  12, 14, 16, 18, 20, 22, 24, 28, 30, 32,
];

import type { TextToolbarExtensions } from "./toolbarExtensions";

export function EditorFontSizeMenu({
  onSelectFontSize,
  selectedFontSize,
  ToolbarBackground = NativeBlurView,
}: {
  onSelectFontSize: (fontSize: number) => void;
  selectedFontSize?: number;
} & Pick<TextToolbarExtensions, "ToolbarBackground">) {
  const sizes =
    selectedFontSize !== undefined &&
    !FONT_SIZE_OPTIONS.includes(selectedFontSize)
      ? [...FONT_SIZE_OPTIONS, selectedFontSize].sort((a, b) => a - b)
      : FONT_SIZE_OPTIONS;
  return (
    <DropdownMenu
      disableTriggerPress
      horizontalAlignment="end"
      items={sizes.map((fontSize) => ({
        id: `editor-font-size-${fontSize}`,
        selected: selectedFontSize === fontSize,
        title: String(fontSize),
        content: (
          <Typography
            color={colors.shades[900]}
            style={styles.fontSizeMenuItem}
            weight={selectedFontSize === fontSize ? 700 : fontWeight.sm}
          >
            {fontSize}
          </Typography>
        ),
        onPress: () => onSelectFontSize(fontSize),
      }))}
      contentStyle={styles.fontSizeMenu}
      panelBackground={
        <ToolbarBackground
          blurStyle="light"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.fontSizeMenuGlass]}
          variant="glass"
        />
      }
      placement="top"
      trigger={(open) => (
        <AppPressable
          accessibilityLabel="More font sizes"
          accessibilityRole="button"
          accessibilityState={{ selected: selectedFontSize !== undefined }}
          onPress={open}
          style={[
            styles.moreChip,
            selectedFontSize !== undefined && styles.actionTileActive,
          ]}
        >
          <Typography
            color={colors.shades[900]}
            numberOfLines={1}
            style={{ fontSize: 15 }}
            weight={fontWeight.sm}
          >
            More
          </Typography>
          <AppIcon
            Icon={ArrowDownLineSvg}
            color={colors.shades[900]}
            size={12}
          />
        </AppPressable>
      )}
    />
  );
}
