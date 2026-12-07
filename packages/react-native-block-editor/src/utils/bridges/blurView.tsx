/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for blurView.
 */
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export type GlassAppearanceChangeEvent = NativeSyntheticEvent<{ isDark: boolean }>;

export function NativeBlurView(_props: ViewProps & { blurStyle?: string; variant?: string; onGlassAppearanceChange?: (event: GlassAppearanceChangeEvent) => void }) {
  return null;
}
