/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Web-aligned column spacing with edit-only input outlines.
 */
import { StyleSheet } from 'react-native';

import { colors } from "../../../../../themes/appTheme";

export const layoutStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    // Web origin/release: lexical/theme/useRichTextTheme.ts:715–719.
    alignItems: 'stretch',
    columnGap: 8,
  },
  editRow: {
    // Adjacent Web grid margins collapse to a single 10px gap.
    marginVertical: 5,
  },
  item: { minWidth: 0 },
  fillCell: { flexGrow: 1 },
  itemPadding: {
    // Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:771–776
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  editItem: {
    // Web: useRichTextTheme.ts:62 — readOnly removes the editing border.
    borderWidth: 1,
    borderColor: colors.shades[200],
    borderStyle: 'dashed',
  },
  input: {
    borderWidth: 0,
  },
});
