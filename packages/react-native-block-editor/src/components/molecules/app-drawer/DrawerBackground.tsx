/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉背景层（AppDrawer / FullScreenDrawer 共享）：渲染在 header/body/footer
 *              之后、铺满整个抽屉表面，支持「统一渐变背景」与自定义背景节点叠加。
 *
 *              两个抽屉此前各写一份同构实现（LinearGradient + pointerEvents="none" 的
 *              absoluteFill 视图），此处收敛；背景层始终铺满抽屉表面（含安全区之上），
 *              内容滚动区域在其上方。
 */
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { absoluteFull } from "../../../themes/appTheme";

import type { DrawerGradientProps } from './types';

export interface DrawerBackgroundProps {
  /**
   * 抽屉统一背景渐变。作为最底层背景层铺满整个抽屉表面（位于 header/body/footer 之后），
   * 用于「整个抽屉统一渐变背景」场景（如创建完成页 #EBFCCF → iosBg）。
   * 与 `background` 可叠加：渐变先渲染（更靠底），`background` 节点后渲染（更靠上）。
   */
  backgroundGradient?: DrawerGradientProps;
  /** 自定义背景节点（铺满抽屉表面、不接收触摸） */
  background?: ReactNode;
}

export function DrawerBackground({
  backgroundGradient,
  background,
}: DrawerBackgroundProps) {
  return (
    <>
      {backgroundGradient ? (
        <LinearGradient
          colors={backgroundGradient.colors}
          locations={backgroundGradient.locations}
          start={backgroundGradient.start}
          end={backgroundGradient.end}
          pointerEvents="none"
          style={[styles.backgroundLayer, backgroundGradient.style]}
        />
      ) : null}
      {background ? (
        <View pointerEvents="none" style={styles.backgroundLayer}>
          {background}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  backgroundLayer: {
    ...absoluteFull,
  },
});
