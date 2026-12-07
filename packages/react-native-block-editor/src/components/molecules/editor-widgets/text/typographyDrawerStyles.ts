/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Format and Fonts panels, Figma 15879:13387 / 16236:19518.
 */
import { StyleSheet } from 'react-native';

import { colors, sizes } from "../../../../themes/appTheme";
import { spacing } from "../../../../themes/designTheme";

export const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingBottom: sizes.xl + sizes.lg,
  },
  // Keep the shadow outside the rounded glass clipping view.
  panelShadow: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    shadowColor: colors.black.a100,
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
  },
  panel: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.white.a100,
    paddingHorizontal: 10,
    paddingVertical: spacing.md,
    overflow: 'hidden',
  },
  fontsPanel: {
    paddingTop: 0,
    paddingBottom: 26,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  fontsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.sm,
    marginBottom: sizes.sm,
  },
  fontsBack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.xs,
    paddingVertical: sizes.xs,
  },
  puller: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.black.a25,
  },
  formatPuller: {
    position: 'absolute',
    bottom: -4,
  },
  fontsPullerTarget: {
    alignItems: 'center',
    paddingTop: sizes.sm,
    paddingBottom: sizes.xs,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.black.a5,
  },
  presetChip: {
    flex: 1,
    minWidth: 0,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  moreChip: {
    height: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.transparent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: sizes.sm,
  },
  presetDivider: {
    width: 2,
    height: 23,
    marginHorizontal: sizes.xs,
    backgroundColor: colors.black.a5,
  },
  presetLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: sizes.xs,
  },
  presetOptions: {
    flex: 1,
    flexDirection: 'row',
  },
  fontSizeMenu: {
    backgroundColor: colors.white.a90,
    borderRadius: 20,
    width: 120,
    paddingVertical: sizes.xs,
  },
  fontSizeMenuGlass: {
    borderRadius: 20,
  },
  fontSizeMenuItem: {
    flex: 1,
    fontSize: 16,
    lineHeight: 1.25,
    textAlign: 'center',
  },
  rows: {
    gap: sizes.xs,
  },
  actionRow: {
    flexDirection: 'row',
    gap: sizes.xs,
  },
  actionTile: {
    flex: 1,
    minWidth: 0,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.transparent,
    backgroundColor: colors.black.a5,
  },
  paragraphMenu: {
    flex: 1,
    alignSelf: 'stretch',
  },
  colorTile: {
    backgroundColor: colors.transparent,
  },
  actionTileActive: {
    borderColor: colors.blue[500],
    backgroundColor: colors.blue[50],
  },
  // heading 段落的 **B** tile disabled 样式。保留 active 边框/底色（反映真实粗体态），
  // 用 opacity 让用户感知「这不能点」。0.6 与 Pressable.pressedOpacity=0.5 区别开，
  // 避免与按压态混淆。
  actionTileHeadingLocked: {
    opacity: 0.6,
  },
  fontLabel: {
    fontSize: 12,
    lineHeight: 1.2,
  },
});
