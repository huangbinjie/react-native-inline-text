/**
 * @author Bin Huang
 * @date 2026-09-28
 * @description Recursive group container for Web protected-content nodes.
 */
import React from 'react';
import { View } from 'react-native';

import type { RichTextNode } from "../../../editor/types";
import { parseCssTextStyle } from "../../../editor/utils/textStyles";
import { colors } from "../../../../../themes/appTheme";

export function GroupViewer({
  node,
  renderChildren,
}: {
  node: RichTextNode;
  renderChildren?: (nodes: RichTextNode[]) => React.ReactNode[];
}) {
  const backgroundColor =
    parseCssTextStyle(node.style).backgroundColor ?? colors.shades.a5;

  return (
    <View
      style={{
        backgroundColor,
      }}
    >
      {renderChildren?.(node.children ?? [])}
    </View>
  );
}
