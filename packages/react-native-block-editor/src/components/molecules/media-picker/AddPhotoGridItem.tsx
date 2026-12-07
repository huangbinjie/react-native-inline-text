/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Shared upload tile for media grids.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AddLineIcon } from "../../atoms/icons/AddLineIcon";
import { AppPressable } from "../../atoms/ui/AppPressable";
import { Typography } from "../../atoms/ui/Typography";
import { colors } from "../../../themes/appTheme";
import { background } from "../../../themes/designTheme";

export interface AddPhotoGridItemProps {
  onPress: () => void;
  disabled?: boolean;
  size: number;
  label?: string;
}

export function AddPhotoGridItem({
  onPress,
  disabled,
  size,
  label,
}: AddPhotoGridItemProps) {
  return (
    <AppPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.root,
        label && styles.labeled,
        { width: size, height: size },
      ]}
    >
      <View style={styles.iconContainer}>
        <AddLineIcon
          color={label ? colors.shades[900] : colors.shades[600]}
          size={32}
        />
      </View>
      {label && (
        <Typography variant="body2" weight={600}>
          {label}
        </Typography>
      )}
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.black.a10,
    borderStyle: 'dashed',
    backgroundColor: background.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labeled: {
    borderColor: colors.shades[900],
    borderRadius: 10,
    backgroundColor: background.primary,
    gap: 4,
  },
  iconContainer: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
