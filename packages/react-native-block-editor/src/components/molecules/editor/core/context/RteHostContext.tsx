/**
 * RteHostContext — View / Edit 共用的轻量 RTE 宿主上下文。
 *
 * 只承载跨模式稳定信息：实际内容宽度、字体默认值和 WidgetRegistry。
 * selection / history / native input 等编辑态状态继续留在各自 Edit Context，
 * 避免只读 Viewer 被编辑器生命周期绑住。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
import React, { createContext, useContext } from 'react';
import type { TextStyle } from 'react-native';

import type { RichTextLinkPayload } from '../../types';
import { useRteFontRuntime } from '../fonts/RteFontRuntimeContext';
import { type FontRequest, SYSTEM_FONT_FAMILY } from '../fonts/fontRuntime';
import { useRteFontResolver } from '../fonts/useRteFontResources';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import type { RteAnchors } from '../runtime/RteAnchors';

export interface RteHostContextValue {
  contentWidth: number;
  defaultFontFamily?: string;
  defaultTextStyle?: TextStyle;
  /** Canvas color shared with detached editor surfaces. */
  defaultBackgroundColor?: string;
  disableLinkNavigation?: boolean;
  onLinkPress?: (payload: RichTextLinkPayload) => void;
  anchors?: RteAnchors;
  setDefaultFontFamily?: (family: string) => boolean;
  widgetRegistry: WidgetRegistry;
}

const RteHostContext = createContext<RteHostContextValue | null>(null);

export function RteHostProvider({
  children,
  value,
}: React.PropsWithChildren<{ value: RteHostContextValue }>) {
  return (
    <RteHostContext.Provider value={value}>{children}</RteHostContext.Provider>
  );
}

export function useOptionalRteHost() {
  return useContext(RteHostContext);
}

export function useRteHost() {
  const context = useOptionalRteHost();

  if (!context) {
    throw new Error('useRteHost must be used within RichTextContainer');
  }

  return context;
}

export function useRteContentWidth() {
  return useRteHost().contentWidth;
}

export function useRteWidgetRegistry() {
  return useRteHost().widgetRegistry;
}

/** Business widgets declare a font and apply its style; preparation stays internal. */
export function useRteFont(options: FontRequest = {}) {
  const host = useOptionalRteHost();
  const runtime = useRteFontRuntime();
  const family = runtime.normalizeFamily(
    options.family ?? host?.defaultFontFamily,
  );
  const weight = options.weight ?? 400;
  const italic = options.italic ?? false;
  const resolveFontFamily = useRteFontResolver([{ family, weight, italic }]);
  const requestedStyle: TextStyle = {
    fontWeight: String(weight) as TextStyle['fontWeight'],
    fontStyle: italic ? 'italic' : 'normal',
  };
  const currentFont =
    resolveFontFamily(family, requestedStyle) ?? SYSTEM_FONT_FAMILY;
  return {
    currentFont,
    fontStyle: {
      ...requestedStyle,
      fontFamily: currentFont,
    } satisfies TextStyle,
  };
}
