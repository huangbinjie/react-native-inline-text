/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Media carousel read rendering and immutable edit projection outside the RTE core.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  WIDGET_CONTROL,
  createRteWidgetDefinition,
  useRteWidget,
} from "../../../editor/runtime";
import { resolveMediaDisplayWidth } from "../../../editor/utils/mediaDimensions";

import { EmbedBlockWrapper } from '../../shared/EmbedBlockWrapper';
import { HiddenSectionPlaceholder } from '../../shared/HiddenSectionPlaceholder';
import { MediaCarouselEditStrip } from './MediaCarouselEditStrip';
import {
  type CarouselDrawerOptions,
  createMediaCarouselInsertOption,
} from './MediaCarouselInsertDrawer';
import { MediaCarouselItemView } from './MediaCarouselItemView';
import type { ResolveCarouselLink } from './carouselLink';
import {
  MEDIA_CAROUSEL_GAP,
  type MediaCarouselItem,
  mediaCarouselAspectRatio,
  mediaCarouselContainerStyle,
  mediaCarouselItemWidth,
} from './mediaCarouselRendering';
import { getMediaCarouselSelectionMenu } from './mediaCarouselSelectionMenu';
import { usePrepareCarouselSave } from './usePrepareCarouselSave';

function ItemSeparator() {
  return <View style={styles.separator} />;
}

interface CarouselOptions extends Pick<
  CarouselDrawerOptions,
  'renderImageDetails'
> {
  resolveLink?: ResolveCarouselLink;
}

export function MediaCarouselWidget({
  renderImageDetails,
  resolveLink,
}: CarouselOptions) {
  const { t } = useTranslation();
  usePrepareCarouselSave();
  const { node, isLast, mode, contentWidth, edit } = useRteWidget();
  const [measurement, setMeasurement] = useState<{
    available: number;
    width: number;
  }>();
  const items = (node.media ?? []) as MediaCarouselItem[];
  // Measurements follow the real wrapper rather than the root width, including
  // nested layouts. Ignore a previous parent's measurement while it is resizing.
  const width =
    measurement?.available === contentWidth
      ? measurement.width
      : resolveMediaDisplayWidth(node.width, contentWidth);
  const itemWidth = mediaCarouselItemWidth(node, items.length, width);
  const itemHeight = itemWidth / mediaCarouselAspectRatio(node.aspectRatio);
  const empty = items.length === 0;
  if (empty && mode === 'view') return null;

  // Web origin/release: apps/web-common/components-ui/lexical/post/nodes/mediaCarousel/
  // view/PostMediaCarouselServerView.tsx:23-66; PostMediaCarouselReadView.tsx:100-119.
  // iOS uses horizontal swiping; Web hover-only arrow controls are not shown.
  // A horizontal FlatList windows growing media arrays without nesting a vertical list.
  // Saved height is intentionally omitted, matching JSON/SSR output.
  return (
    <EmbedBlockWrapper isLast={isLast}>
      <View
        testID="media-carousel"
        nativeID={node.id ?? undefined}
        style={mediaCarouselContainerStyle(node)}
        onLayout={({ nativeEvent }) => {
          const nextWidth = nativeEvent.layout.width;
          if (nextWidth > 0)
            setMeasurement({ available: contentWidth, width: nextWidth });
        }}
      >
        {empty ? (
          // Web: apps/web-common/components-ui/lexical/post/nodes/mediaCarousel/view/
          // PostMediaCarouselEditReadView.tsx:60-63.
          <HiddenSectionPlaceholder
            title={t('event:ImageCarousel')}
            description={t('event:ImageCarouselEmptyDesc')}
            hiddenDescription={t('event:ImageCarouselHiddenDesc')}
          />
        ) : edit ? (
          <MediaCarouselEditStrip
            items={items}
            width={itemWidth}
            height={itemHeight}
            renderImageDetails={renderImageDetails}
          />
        ) : (
          <FlatList
            horizontal
            keyboardShouldPersistTaps="always"
            testID="media-carousel-list"
            data={items}
            extraData={`${itemWidth}:${itemHeight}:${mode}`}
            showsHorizontalScrollIndicator={false}
            ItemSeparatorComponent={ItemSeparator}
            keyExtractor={(item, index) => item.id ?? String(index)}
            getItemLayout={(_, index) => ({
              length: itemWidth,
              offset: (itemWidth + MEDIA_CAROUSEL_GAP) * index,
              index,
            })}
            style={{ height: itemHeight }}
            renderItem={({ item }) => (
              <View
                testID="media-carousel-item"
                style={{
                  width: itemWidth,
                  height: itemHeight,
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
              >
                <MediaCarouselItemView
                  item={item}
                  width={itemWidth}
                  height={itemHeight}
                  resolveLink={resolveLink}
                />
              </View>
            )}
          />
        )}
      </View>
    </EmbedBlockWrapper>
  );
}

export function createMediaCarouselWidgetDefinition(
  options?: CarouselDrawerOptions & { component?: React.ComponentType },
) {
  return createRteWidgetDefinition({
    component: options?.component ?? MediaCarouselWidget,
    key: 'media-carousel',
    wireType: 'media-carousel',
    insert: createMediaCarouselInsertOption(options),
    selectionControls: () => ({
      topLeft: WIDGET_CONTROL.DRAG,
      bottomLeft: WIDGET_CONTROL.MENU,
    }),
    selectionMenu: context => getMediaCarouselSelectionMenu(context, options),
  });
}

export const mediaCarouselWidgetDefinition =
  createMediaCarouselWidgetDefinition();

const styles = StyleSheet.create({
  separator: { width: MEDIA_CAROUSEL_GAP },
});
