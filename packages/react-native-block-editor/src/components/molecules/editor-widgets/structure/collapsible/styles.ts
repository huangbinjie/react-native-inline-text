/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Shared Web collapsible layout and edit-only content outline.
 */
import { StyleSheet } from 'react-native';

import { colors } from "../../../../../themes/appTheme";

const DIVIDER_WIDTH = 1;

// Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:293,299,333.
export const collapsibleStyles = StyleSheet.create({
  // Web: useRichTextTheme.ts:289 — separate the bottom divider from the next block.
  blockSpacing: {
    marginBottom: 8,
  },
  divider: {
    borderTopWidth: DIVIDER_WIDTH,
    borderBottomWidth: DIVIDER_WIDTH,
  },
  overlapDivider: { marginTop: -DIVIDER_WIDTH },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  titleContent: {
    rowGap: 8,
  },
  // Web useRichTextTheme.ts:333-358 preserves the supplied children in row-reverse.
  viewHeader: { flexDirection: 'row-reverse' },
  viewTitleText: { flexGrow: 1, flexShrink: 1, minWidth: 1 },
  hidden: { display: 'none' },
  toggle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    marginBottom: 16,
  },
  // Web outlines do not take layout space; match the compact 2px outline offset.
  editContentOutline: {
    position: 'absolute',
    top: -3,
    bottom: -3,
    left: -3,
    right: -3,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.shades[200],
  },
  input: {
    borderWidth: 0,
  },
});
