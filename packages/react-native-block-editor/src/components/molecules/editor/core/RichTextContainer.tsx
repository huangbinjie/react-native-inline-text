/**
 * RichTextContainer — View / Edit 共用的 RTE 尺寸与 Registry 宿主。
 *
 * 业务页面不再自行使用 screenWidth - padding 推算宽度。Container 通过内部
 * onLayout 测量真正可用的内容宽度，并通过 RteHostContext 提供给所有 Widget。
 * 首帧使用 window width 作为安全兜底，onLayout 后切换到真实容器宽度。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
import { useMemoizedFn } from 'ahooks';
import React, { useMemo, useState } from 'react';
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  type TextStyle,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';

import type { RichTextLinkPayload } from '../types';
import { RteFontScope } from './fonts/RteFontScope';
import type { FontRuntime } from './fonts/fontRuntime';
import type { WidgetRegistry } from './registry/WidgetRegistry';
import { type AnchorScroll, RteAnchors } from './runtime/RteAnchors';

export interface RichTextContainerProps extends React.PropsWithChildren {
  minContentWidth?: number;
  initialContentWidth?: number;
  defaultFontFamily?: string;
  defaultTextStyle?: TextStyle;
  defaultBackgroundColor?: string;
  disableLinkNavigation?: boolean;
  onLinkPress?: (payload: RichTextLinkPayload) => void;
  anchorScrollRef?: React.RefObject<unknown>;
  anchorScrollOffsetRef?: React.RefObject<number>;
  onDefaultFontFamilyChange?: (family: string) => void;
  fontRuntime?: FontRuntime;
  style?: StyleProp<ViewStyle>;
  widgetRegistry: WidgetRegistry;
}

export function RichTextContainer({
  children,
  defaultFontFamily,
  defaultTextStyle,
  defaultBackgroundColor,
  disableLinkNavigation,
  onLinkPress,
  anchorScrollRef,
  anchorScrollOffsetRef,
  onDefaultFontFamilyChange,
  fontRuntime,
  minContentWidth = 1,
  initialContentWidth,
  style,
  widgetRegistry,
}: RichTextContainerProps) {
  const { width: windowWidth } = useWindowDimensions();
  const getScroll = useMemoizedFn(() => ({
    node: (anchorScrollRef?.current ?? null) as AnchorScroll | null,
    offset: anchorScrollOffsetRef?.current ?? 0,
  }));
  const [anchors] = useState(() => new RteAnchors(getScroll));
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(
    initialContentWidth ?? null,
  );
  const resolvedWidth = Math.max(measuredWidth ?? windowWidth, minContentWidth);
  const contextValue = useMemo(
    () => ({
      contentWidth: resolvedWidth,
      widgetRegistry,
      defaultTextStyle,
      defaultBackgroundColor,
      disableLinkNavigation,
      onLinkPress,
      anchors,
    }),
    [
      resolvedWidth,
      widgetRegistry,
      defaultTextStyle,
      defaultBackgroundColor,
      disableLinkNavigation,
      onLinkPress,
      anchors,
    ],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.floor(event.nativeEvent.layout.width);

    if (nextWidth > 0) {
      setMeasuredWidth(current =>
        current === nextWidth ? current : nextWidth,
      );
    }
  };

  return (
    <View style={[styles.container, style]}>
      <View onLayout={handleLayout} style={styles.content}>
        <RteFontScope
          host={contextValue}
          defaultFontFamily={defaultFontFamily}
          onDefaultFontFamilyChange={onDefaultFontFamilyChange}
          fontRuntime={fontRuntime}
        >
          {children}
        </RteFontScope>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  content: {
    width: '100%',
  },
});
