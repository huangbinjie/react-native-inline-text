import { clamp, isNumber } from 'es-toolkit';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type SafeAreaMode = 'none' | 'top' | 'bottom' | 'both';

export interface UsePercentScreenHeightOptions {
  safeArea?: SafeAreaMode;
  offset?: number;
}

/**
 * 屏高换算：number = 像素（直接用），`${number}%` = 屏高百分比，null = 不固定（自适应）。
 * 返回 null 表示不设定高度（由调用方走自适应路径）。
 */
export function usePercentScreenHeight(
  value: number | `${number}%` | null,
  options: UsePercentScreenHeightOptions = {},
): number | null {
  const { safeArea = 'none', offset = 0 } = options;
  const { height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return useMemo(() => {
    if (value == null) {
      return null;
    }

    let safeAreaOffset = 0;
    if (safeArea === 'top' || safeArea === 'both') {
      safeAreaOffset += insets.top;
    }
    if (safeArea === 'bottom' || safeArea === 'both') {
      safeAreaOffset += insets.bottom;
    }

    // 数字 = 像素值；百分比字符串 = 屏高百分比
    if (isNumber(value)) {
      return Math.max(0, value - safeAreaOffset - offset);
    }

    const percent = Number.parseFloat(value);
    const safePercent = Number.isFinite(percent) ? percent : 0;
    const normalizedPercent = clamp(safePercent, 0, 100);

    const calculatedHeight =
      (screenHeight * normalizedPercent) / 100 - safeAreaOffset - offset;

    return Math.max(0, calculatedHeight);
  }, [insets.bottom, insets.top, offset, safeArea, screenHeight, value]);
}
