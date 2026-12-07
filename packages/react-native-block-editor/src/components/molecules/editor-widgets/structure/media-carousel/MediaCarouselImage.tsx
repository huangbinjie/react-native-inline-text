/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Accessible carousel cover image with the shared image fallback.
 */
import React from 'react';
import { View } from 'react-native';

import { AppImage } from "../../../../atoms/ui/AppImage";

export function MediaCarouselImage({
  uri,
  alt,
  width,
  height,
}: {
  uri: string;
  alt: string;
  width: number;
  height: number;
}) {
  return (
    <View accessibilityRole="image" accessibilityLabel={alt}>
      <AppImage
        key={uri}
        source={{ uri }}
        width={width}
        height={height}
        resizeMode="cover"
      />
    </View>
  );
}
