/**
 * BlockLoadingOverlay — editor block host 的加载遮罩。
 *
 * 覆盖在 block 上方，显示半透明遮罩和 loading 指示器。
 * 用于媒体上传等耗时操作的视觉反馈。
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { colors } from "../../../../themes/appTheme";

interface BlockLoadingOverlayProps {
  visible: boolean;
}

export function BlockLoadingOverlay({ visible }: BlockLoadingOverlayProps) {
  if (!visible) {
    return null;
  }

  return (
    <View style={styles.overlay} pointerEvents="none">
      <View style={styles.loadingContainer}>
        <ActivityIndicator size={28} color={colors.white.a100} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.black.a35,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.black.a40,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
