import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { colors } from "../../themes/appTheme";

export interface LoadingProps {
  size?: 'small' | 'large' | number;
  color?: string;
  style?: ViewStyle;
  animating?: boolean;
  hidesWhenStopped?: boolean;
  fullScreen?: boolean;
}

export function Loading({
  style,
  size = 'small',
  color = colors.shades[900],
  animating = true,
  hidesWhenStopped = true,
  fullScreen = false,
}: LoadingProps) {
  return (
    <View style={[styles.center, fullScreen && styles.fullScreen, style]}>
      <ActivityIndicator
        size={size}
        color={color}
        animating={animating}
        hidesWhenStopped={hidesWhenStopped}
      />
    </View>
  );
}

// 创建Loading组件样式
const styles = StyleSheet.create({
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreen: {
    flex: 1,
  },
});
