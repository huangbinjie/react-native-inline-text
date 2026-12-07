/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Paragraph, quote and list view styles owned by the external text nodes.
 */
import { StyleSheet } from 'react-native';

import { colors } from "../../../../themes/appTheme";

export const textNodeViewStyles = StyleSheet.create({
  emptyParagraph: {
    width: '100%',
  },
  quoteBlock: {
    borderLeftColor: colors.shades[200],
    borderLeftWidth: 3,
    paddingLeft: 12,
  },
  listContainer: {
    width: '100%',
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  listItemSpacing: {
    marginBottom: 0,
  },
  listItemMarker: {
    // width 由 renderListNode 按列表最长 marker 动态注入（对齐浏览器
    // list-style: outside：整个列表 marker 列宽取最长 marker，i. 与 iii.
    // 内容左缘对齐且都不折行）。等宽字体下字符宽 ≈ 0.6 × fontSize。
    paddingRight: 8,
    color: colors.shades[700],
    fontSize: 14,
    lineHeight: 20,
    // 同一列表共享 marker 列宽，配合 tabular-nums / 右对齐保持内容左缘稳定。
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  listItemContent: {
    flex: 1,
    minWidth: 0,
  },
});
