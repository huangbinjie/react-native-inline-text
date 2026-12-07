/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Media carousel item visibility and link presentation.
 */
import React from 'react';
import { Alert, View } from 'react-native';

import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { useRteWidget } from "../../../editor/runtime";

import { MediaCarouselImage } from './MediaCarouselImage';
import {
  type ResolveCarouselLink,
  resolveOrdinaryCarouselLink,
} from './carouselLink';
import type { MediaCarouselItem } from './mediaCarouselRendering';

export function MediaCarouselItemView({
  item,
  width,
  height,
  resolveLink = resolveOrdinaryCarouselLink,
}: {
  item: MediaCarouselItem;
  width: number;
  height: number;
  resolveLink?: ResolveCarouselLink;
}) {
  const { mode, view } = useRteWidget();
  const link = item.link;
  // Web #17868: lexical/post/nodes/mediaCarousel/utils/migrateMediaCarouselItem.ts:48-52.
  const uri =
    item.mediaSrc ?? item.src ?? item.mediaCoverSrc ?? item.imageSrc ?? '';
  const alt = item.altText ?? '';
  const image = (
    <MediaCarouselImage uri={uri} alt={alt} width={width} height={height} />
  );
  // Web origin/release: apps/web-common/components-ui/lexical/post/nodes/mediaCarousel/
  // view/PostMediaCarouselItem.tsx:35-90; PostMediaCarouselItemLink.tsx:27-64.
  // Native renders plain images without Web's full-screen preview.
  if (mode === 'edit' || !link) return image;
  const state = resolveLink(link);
  if (state.kind === 'hidden') return null;
  if (state.kind === 'plain') return image;
  return (
    <AppPressable
      accessibilityRole="link"
      accessibilityLabel={
        alt || (state.kind === 'url' ? state.url : state.message)
      }
      onPress={() => {
        if (state.kind === 'message') Alert.alert(state.message);
        else
          view?.onLinkPress({
            node: { ...item, ...link },
            url: state.url,
          });
      }}
    >
      <View>{image}</View>
    </AppPressable>
  );
}
