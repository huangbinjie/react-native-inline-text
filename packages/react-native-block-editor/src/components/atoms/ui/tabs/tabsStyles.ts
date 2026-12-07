/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description Tabs 样式表（tab bar / segment / 两种指示器外形 / 复合 label 容器），
 *              从 Tabs.tsx 拆出，行为不变。
 */
import { StyleSheet } from 'react-native';

import { colors } from "../../../../themes/appTheme";

import { UNDERLINE_INDICATOR_HEIGHT } from './tabsConstants';

export const tabsStyles = StyleSheet.create({
  scrollableContent: {
    minWidth: '100%',
  },
  scrollableTabBar: {
    alignSelf: 'flex-start',
  },
  tabBar: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: colors.shades[100],
    backgroundColor: colors.white.a100,
  },
  segmentedContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 30,
    padding: 4,
  },
  tabButton: {
    position: 'relative',
    justifyContent: 'center',
  },
  // 复合 label（ReactNode）的承载容器。垂直对齐依赖两点：本容器居中，
  // 以及消费方文字使用 context 下发的 labelFontSize（与纯文字 tab 同一行盒高度）。
  compositeLabel: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    zIndex: 1,
    flexShrink: 0,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  // underline 指示器外形（底部小横线）：动态 width/translateX 由 SlidingIndicator 接管，
  // 此处不含 width（静态 width 会与动画值冲突）
  underlineIndicator: {
    position: 'absolute',
    left: 0,
    bottom: -1,
    height: UNDERLINE_INDICATOR_HEIGHT,
    borderRadius: 999,
  },
  segmentedIndicator: {
    position: 'absolute',
    left: 0,
    // 高度用静态 top/bottom 撑满容器（配合 segmentedContainer padding:4）——
    // 不使用动画 height：几何只靠 x/width 驱动，sharedValue 失效面最小
    top: 4,
    bottom: 4,
    width: 0,
    borderRadius: 30,
  },
});
