/**
 * editor/styles — 富文本渲染共享样式表。
 *
 * 被 blocks 和 renderers 共用。
 * Source-of-truth 在此文件。
 */
import { StyleSheet } from 'react-native';

export const richTextStyles = StyleSheet.create({
  katanaDocument: {
    width: '100%',
  },
  blockSpacing: {
    marginBottom: 0,
  },
});
