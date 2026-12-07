/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for useOptimizedImageSource.
 */
import type { ImageSourcePropType } from 'react-native';

export function useOptimizedImageSource({ source }: {
  source?: ImageSourcePropType;
  width: number;
  disableOptimize?: boolean;
}) {
  return source;
}
