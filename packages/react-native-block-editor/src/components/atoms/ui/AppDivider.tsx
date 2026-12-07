import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { Divider } from 'react-native-paper';

import { colors, sizes } from "../../../themes/appTheme";

export const AppDivider = ({
  fullBleed = false,
  style,
}: {
  /** 通栏（full-bleed）分割线：负边距抵消 ScreenContainer 内容横向边距，用于「区域边界」。
   *  不传则为区域内分割线（随内容边距内缩）。口径见
   *  navigation/screens/product/AGENTS.md「分割线口径（两个 Tab 共用）」 */
  fullBleed?: boolean;
  style?: StyleProp<ViewStyle>;
}) => <Divider style={[styles.root, fullBleed && styles.fullBleed, style]} />;

const styles = StyleSheet.create({
  root: {
    height: 1,
    backgroundColor: colors.shades[100],
  },
  fullBleed: {
    marginHorizontal: -sizes.md,
  },
});
