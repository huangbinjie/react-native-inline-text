/**
 * editor-widgets/shared — 只读 viewer 共享工具。
 *
 * 包含各 widget 共用的包裹器与通用 props。
 */
import React from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { richTextStyles } from "../../editor/view/styles";
import type { RichTextNode } from "../../editor/view/types";
import { colors } from "../../../../themes/appTheme";

import { useDefaultWidgetStyles } from './defaultWidgetStyles';

// ---------------------------------------------------------------------------
// 通用 props
// ---------------------------------------------------------------------------

export interface EmbedProps {
  isLast: boolean;
  node: RichTextNode;
}

// ---------------------------------------------------------------------------
// 包裹器
// ---------------------------------------------------------------------------

export function EmbedBlockWrapper({
  children,
  isLast,
  showDivider = false,
  dividerColor,
  style,
}: {
  children: React.ReactNode;
  isLast: boolean;
  showDivider?: boolean;
  dividerColor?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const widgetStyles = useDefaultWidgetStyles();
  const resolvedDividerColor =
    dividerColor ?? widgetStyles.dividerColor ?? colors.shades[200];

  return (
    // Web: apps/web-common/components-ui/lexical/post/nodes/eventMedia/view/PostEventMediaContainer.tsx:37-45
    <View
      style={[
        !isLast ? richTextStyles.blockSpacing : undefined,
        style,
        showDivider
          ? {
              borderBottomWidth: 1,
              borderBottomColor: resolvedDividerColor,
              paddingBottom: 20,
            }
          : undefined,
      ]}
    >
      {children}
    </View>
  );
}
