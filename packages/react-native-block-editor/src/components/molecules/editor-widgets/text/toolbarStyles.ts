/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text controls presentation.
 *
 * ## 文件组织
 * - toolbarStyles.ts: presentation styles.
 */
import { StyleSheet } from 'react-native';

import { colors, sizes } from "../../../../themes/appTheme";
import { border, brand } from "../../../../themes/designTheme";

import { EDITOR_TOOLBAR_VISIBLE_HEIGHT } from '../../editor/edit/constants';

const IOS_TOOLBAR_OVERLAP = 12;
const IOS_TOOLBAR_TOTAL_HEIGHT =
  EDITOR_TOOLBAR_VISIBLE_HEIGHT + IOS_TOOLBAR_OVERLAP;

export const styles = StyleSheet.create({
  // 四周扩散阴影外壳。shadow 提到外层原因：accessoryRail/inlineShell 带
  // overflow:'hidden'（为了裁切 ScrollView 纵向潣出），iOS 上
  // layer.masksToBounds=true 会同时裁掉自身 shadow。所以把 shadow 拱到外层
  // 无裁切的 wrapper 上。borderRadius 跟 inner 一致让 shadow 形状是圆角胶囊。
  // offset={0,0} + shadowRadius=18 让阴影四周均衡扩散——不再是原来偏下的投影。
  shellShadow: {
    borderRadius: 30,
    shadowColor: colors.black.a100,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  accessoryStickyContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  accessoryShell: {
    height: IOS_TOOLBAR_TOTAL_HEIGHT,
    justifyContent: 'flex-start',
    paddingHorizontal: sizes.md,
    paddingTop: sizes.xs,
    paddingBottom: IOS_TOOLBAR_OVERLAP,
    backgroundColor: colors.transparent,
  },
  accessoryRail: {
    height: 46,
    borderRadius: 30,
    borderWidth: 0,
    backgroundColor: colors.transparent,
    overflow: 'hidden',
  },
  inlineShell: {
    height: 46,
    borderRadius: 30,
    borderWidth: 0,
    backgroundColor: colors.transparent,
    overflow: 'hidden',
  },
  // ScrollView 内容铺在玻璃层上面
  contentScroller: {
    backgroundColor: colors.transparent,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: sizes.sm,
    paddingVertical: 0,
    gap: sizes.xs,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    gap: sizes.xs,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  inlineButton: {
    minWidth: 46,
    minHeight: 32,
    borderRadius: 16,
    paddingHorizontal: sizes.sm,
  },
  accessoryButton: {
    minWidth: 46,
    minHeight: 32,
    borderRadius: 16,
    paddingHorizontal: sizes.sm,
  },
  prominentButton: {
    minWidth: 82,
    minHeight: 32,
    borderRadius: 8,
    backgroundColor: colors.shades[100],
    paddingHorizontal: sizes.md - 2,
  },
  buttonActive: {
    backgroundColor: colors.blue[50],
    borderWidth: 1,
    borderColor: colors.blue[500],
  },
  darkProminentButton: { backgroundColor: colors.white.a20 },
  darkButtonActive: {
    backgroundColor: colors.white.a20,
    borderWidth: 1,
    borderColor: colors.blue[300],
  },
  divider: {
    width: 2,
    height: 23,
    borderRadius: 999,
    backgroundColor: border.default,
  },
  darkDivider: { backgroundColor: colors.white.a30 },
  iconCircle: {
    width: sizes.xl,
    height: sizes.xl,
    borderRadius: sizes.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.primary,
  },
  inlineButtonLabel: {
    fontSize: 15,
    letterSpacing: -0.24,
  },
  accessoryButtonLabel: {
    fontSize: 15,
    letterSpacing: -0.24,
  },
  prominentButtonLabel: {
    fontSize: 15,
    letterSpacing: -0.24,
  },
});
