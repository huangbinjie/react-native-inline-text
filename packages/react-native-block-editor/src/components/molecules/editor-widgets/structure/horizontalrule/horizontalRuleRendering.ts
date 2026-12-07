/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Project horizontalrule JSON dimensions and alignment into native layout.
 */
import { clamp } from 'es-toolkit';
import type { ViewStyle } from 'react-native';

import type { RichTextNode } from "../../../editor/types";
import { parseLength } from "../../../editor/utils/common";

import { rteNodeAlignSelf } from '../../shared/rteNodePosition';

// Web origin/release: apps/web-common/components-ui/lexical/
// utils/dom/buildDecoratorDimStyles.ts:11-20 and
// nodes/utilities/getPositionedNodeClassName.ts:16-37.
export function getHorizontalRuleContainerStyle(node: RichTextNode): ViewStyle {
  const rawWidth = typeof node.width === 'string' ? node.width : '';
  const width = rawWidth.trim();
  let nativeWidth: ViewStyle['width'] = '100%';
  const percentage = width.match(/^([+-]?(?:\d+\.?\d*|\.\d+))%$/);
  if (percentage) {
    // Yoga cannot use a negative width; valid percentages follow the local parent
    // (including list/column/table content) and resize without a DOM hydrator.
    nativeWidth = `${clamp(Number(percentage[1]), 0, 100)}%`;
  } else if (/^(?:\d+\.?\d*|\.\d+)(?:px|rem)$/.test(width) || width === '0') {
    nativeWidth = parseLength(width);
  }
  // Default alignment uses the original wire width, before percentage clamping.
  const alignSelf = rteNodeAlignSelf(node);
  // Native preserves legacy float alignment; adjacent text cannot wrap a View.
  return { width: nativeWidth, maxWidth: '100%', alignSelf };
}
