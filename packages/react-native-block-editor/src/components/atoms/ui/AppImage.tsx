import { useCreation, useMemoizedFn } from 'ahooks';
import { isNumber } from 'es-toolkit';
import { isObject } from 'es-toolkit/compat';
import React, { FC, useState } from 'react';
import {
  Image,
  ImageResizeMode,
  ImageSourcePropType,
  ImageStyle,
  StyleProp,
  StyleSheet,
  View,
} from 'react-native';

import PlaceholderSvg from "../../../assets/svgs/placeholder.svg";
import { useOptimizedImageSource } from "../../../hooks/image/useOptimizedImageSource";
import { AppImageSize, IMAGE_SIZES } from "../../../utils/image/types";
import { logDebug } from "../../../utils/system/logger";

const LOG_TAG = 'AppImage';

/**
 * RN 0.87 生成版样式类型属性均为 readonly，逐属性赋值需可变副本（迁移映射文档 §3 方案 A）
 */
type Writable<T extends object> = { -readonly [K in keyof T]: T[K] };

export interface AppImageProps {
  // === 图片源 ===
  source?: ImageSourcePropType;

  // === 尺寸 ===
  size?: AppImageSize;
  width?: number;
  height?: number;

  // === 样式 ===
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;

  // === 图片优化 ===
  disableOptimize?: boolean;

  // === 事件回调 ===
  onLoad?: () => void;
  onError?: (error: unknown) => void;
}

export const AppImage: FC<AppImageProps> = ({
  source,
  width,
  height,
  style,
  size = 'lg',
  resizeMode = 'cover',
  disableOptimize = false,
  onLoad,
  onError,
  ...restProps
}) => {
  const isEmptySource =
    !source || (isObject(source) && 'uri' in source && !source.uri);
  const [hasError, setHasError] = useState(isEmptySource);

  // === 缓存最终样式 ===
  const finalStyle = useCreation(() => {
    const result: Writable<ImageStyle> = {};

    if (style) {
      const flattenedStyle = StyleSheet.flatten(style);
      if (isNumber(flattenedStyle?.width)) {
        result.width = flattenedStyle.width;
      }
    }

    if (!result.width && width) {
      result.width = width;
    }

    if (!result.width) {
      result.width = IMAGE_SIZES[size];
    }

    result.height = height || result.width;
    return result;
  }, [style, width, size, height]);

  // === 缓存图片源 ===
  const imageSource = useOptimizedImageSource({
    source,
    width: finalStyle.width as number,
    disableOptimize,
  });

  // === 稳定的回调函数 ===
  const handleLoad = useMemoizedFn(() => {
    setHasError(false);
    onLoad?.();
  });

  const handleError = useMemoizedFn((error: unknown) => {
    logDebug(LOG_TAG, 'error:', { source, error });
    setHasError(true);
    onError?.(error);
  });

  // === 主渲染 ===
  if (hasError) {
    return (
      <View style={[finalStyle, style]}>
        <PlaceholderSvg
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
        />
      </View>
    );
  }

  return (
    <Image
      key={
        isObject(source) && 'uri' in source
          ? source.uri
          : JSON.stringify(source)
      }
      source={imageSource}
      style={[finalStyle, style]}
      resizeMode={resizeMode}
      onLoad={handleLoad}
      onError={handleError}
      {...restProps}
    />
  );
};
