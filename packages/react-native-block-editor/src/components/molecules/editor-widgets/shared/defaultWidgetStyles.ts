/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Presentation values shared by the default widget components.
 */
import { createContext, useContext, useMemo } from 'react';
import type { TextStyle } from 'react-native';

import { useOptionalRteHost } from '../../editor/core/context/RteHostContext';

interface DefaultWidgetStyles {
  bodyText?: Pick<TextStyle, 'color' | 'fontFamily'>;
  placeholderText?: { color: string; fontFamily?: string };
  sectionTitleColor?: string;
  dividerColor?: string;
  surfaceColor?: string;
}

export const DefaultWidgetStylesContext = createContext<DefaultWidgetStyles>(
  {},
);

export function useDefaultWidgetStyles() {
  return useContext(DefaultWidgetStylesContext);
}

/** Ordinary input style props, inheriting any more local RTE text defaults. */
export function useWidgetInputStyle(): TextStyle | undefined {
  const { bodyText } = useDefaultWidgetStyles();
  const host = useOptionalRteHost();
  const fontFamily = host?.defaultFontFamily ?? bodyText?.fontFamily;
  const defaults = host?.defaultTextStyle;
  return useMemo(
    () =>
      bodyText ? { color: bodyText.color, fontFamily, ...defaults } : defaults,
    [bodyText, defaults, fontFamily],
  );
}
