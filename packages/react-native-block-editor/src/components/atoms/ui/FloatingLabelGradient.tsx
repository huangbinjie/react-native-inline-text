import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { colors } from "../../../themes/appTheme";

/**
 * 浮动 label 背景渐变：顶部不透明白 → 底部 30% 纯透明，
 * 临界点（约 55%→65%）迅速变白，避免均匀渐变的生硬感。
 * 复用位置：AppTextInput 自定义浮动 label、SelectFieldForm 全宽浮动 label。
 *
 * 注意：paddingHorizontal 放在内部 content View，而非 LinearGradient 容器本身。
 * 否则带 numberOfLines 的 Text 子节点会被按「含 padding 的宽度」约束而右截断，
 * 末尾的必填 * 号会被裁掉一半。
 */
export const FLOATING_LABEL_GRADIENT_COLORS = [
  colors.white.a100,
  colors.white.a100,
  'rgba(255,255,255,0)',
  'rgba(255,255,255,0)',
];

export const FLOATING_LABEL_GRADIENT_LOCATIONS = [0, 0.61, 0.61, 1];

export function FloatingLabelGradient({
  style,
  children,
}: {
  /** 定位样式（position/top/left 等），与 base 合并 */
  style?: ViewStyle;
  children?: React.ReactNode;
}) {
  return (
    <LinearGradient
      colors={FLOATING_LABEL_GRADIENT_COLORS}
      locations={FLOATING_LABEL_GRADIENT_LOCATIONS}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      pointerEvents="none"
      style={[styles.base, style]}
    >
      <View style={styles.content}>{children}</View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    zIndex: 1,
  },
  content: {
    paddingHorizontal: 4,
  },
});
