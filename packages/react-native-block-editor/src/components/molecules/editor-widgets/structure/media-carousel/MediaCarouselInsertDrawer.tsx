/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Configure and insert a carousel from device images or a host media source.
 */
import { uniqBy } from 'es-toolkit';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type LayoutChangeEvent,
  type ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedRef,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';

import MoveIcon from "../../../../../assets/svgs/icons/arrow/move_line.svg";
import ImageCarouselLineSvg from "../../../../../assets/svgs/icons/editor/image_carousel_line.svg";
import { CloseLineIcon } from "../../../../atoms/icons/CloseLineIcon";
import { EditLineIcon } from "../../../../atoms/icons/EditLineIcon";
import { AppButton } from "../../../../atoms/ui/AppButton";
import { AppIcon } from "../../../../atoms/ui/AppIcon";
import { AppIconButton } from "../../../../atoms/ui/AppIconButton";
import { AppImage } from "../../../../atoms/ui/AppImage";
import { Typography } from "../../../../atoms/ui/Typography";
import { StackDrawer } from "../../../app-drawer/stack/StackDrawer";
import { StackScreenContainer } from "../../../app-drawer/stack/StackScreenContainer";
import { createDrawerStackNavigator } from "../../../app-drawer/stack/createDrawerStackNavigator";
import type { WidgetInsertDefinition } from "../../../editor/runtime";
import type { RichTextNode } from "../../../editor/types";
import { AddPhotoGridItem } from "../../../media-picker/AddPhotoGridItem";
import {
  SortableGrid,
  type SortableGridInjectedProps,
} from "../../../sortable-grid/SortableGrid";
import type { SortableGridExternalScroll } from "../../../sortable-grid/types";
import {
  GRID_GAP,
  getGridCols,
  gridItemWidth,
} from "../../../../../hooks/device/gridLayout";
import { colors, sizes } from "../../../../../themes/appTheme";

import { generateId } from '../../../editor/utils/random';
import {
  type RteInsertAsset,
  usePickRteMedia,
} from '../../media/usePickRteMedia';
import {
  CarouselImageDetails,
  type RenderCarouselImageDetails,
} from './CarouselImageDetails';
import {
  type CarouselDraftAsset,
  carouselAssetKey,
  createCarouselDraftNode,
  readCarouselDraft,
} from './mediaCarouselDraft';

type InsertProps = Parameters<
  NonNullable<WidgetInsertDefinition<RichTextNode>['renderInsertDrawer']>
>[0];

export interface CarouselMediaPickerProps {
  selected: readonly RteInsertAsset[];
  onToggle: (asset: RteInsertAsset) => void;
  externalScroll: SortableGridExternalScroll;
  renderHeader: (sourceControls?: ReactNode) => ReactNode;
  footer: ReactNode;
  picking: boolean;
}

export type RenderCarouselMediaPicker = (
  props: CarouselMediaPickerProps,
) => ReactNode;

export interface CarouselDrawerOptions {
  renderMediaPicker?: RenderCarouselMediaPicker;
  renderImageDetails?: RenderCarouselImageDetails;
}

const CAROUSEL_STEP = {
  IMAGES: 'images',
  EDIT: 'edit',
} as const;
const Stack = createDrawerStackNavigator<{
  images: undefined;
  edit: { asset: CarouselDraftAsset };
}>();

// Web origin/release: lexical/post/plugin/imageCarousel/editor/steps/all-items/
// MediaCarouselConfigurationAllItemsStep.tsx:38-77; context/MediaCarouselConfigurationContextProvider.tsx:7-11.
export function MediaCarouselInsertDrawer({
  renderMediaPicker,
  renderImageDetails,
  node,
  getRootBlockInstances,
  onSubmit,
  ...restProps
}: Omit<InsertProps, 'onClosed'> &
  CarouselDrawerOptions & {
    onClosed?: () => void;
    node?: RichTextNode;
  }) {
  const { t } = useTranslation();
  const [assets, setAssets] = useState(() => readCarouselDraft(node));
  const sortedIndices = useRef<number[] | undefined>(undefined);
  const getOrderedAssets = () =>
    sortedIndices.current?.map(index => assets[index]) ?? assets;
  const changeAssets = (
    change: (ordered: CarouselDraftAsset[]) => CarouselDraftAsset[],
  ) => {
    const next = change(getOrderedAssets());
    sortedIndices.current = undefined;
    setAssets(next);
  };
  const [width, setWidth] = useState(0);
  const order = useMemo(
    () => JSON.stringify(assets.map(asset => asset.id)),
    [assets],
  );
  const append = (added: RteInsertAsset[]) =>
    changeAssets(current => uniqBy([...current, ...added], carouselAssetKey));
  const { pick, picking } = usePickRteMedia('photo', append);
  const columns = getGridCols(width);
  const tileSize = gridItemWidth(width, columns);
  const gridRows = Math.ceil((assets.length + 1) / columns);
  const scrollViewRef = useAnimatedRef<ScrollView>();
  const scrollY = useScrollOffset(scrollViewRef);
  const viewportHeight = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const externalScroll = {
    scrollViewRef,
    scrollY,
    viewportHeight,
    contentHeight,
  };

  return (
    <StackDrawer
      {...restProps}
      title={route =>
        t(
          route?.name === CAROUSEL_STEP.EDIT
            ? 'event:EditImage'
            : node
              ? 'event:ManageImages'
              : 'event:InsertImageCarousel',
        )
      }
      height="90%"
      destroyOnClose
      pullToClose={false}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: colors.white.a100 },
        }}
      >
        <Stack.Screen name={CAROUSEL_STEP.IMAGES}>
          {({ navigation }) => {
            const renderHeader = (sourceControls?: ReactNode) => (
              <View style={styles.selectionHeader}>
                <Typography weight={700}>
                  {t('event:CarouselImages')}
                </Typography>
                <Typography variant="body2" color={colors.shades[600]}>
                  {t('event:CarouselImageOrderHint')}
                </Typography>
                <View
                  onLayout={event => setWidth(event.nativeEvent.layout.width)}
                  style={
                    tileSize > 0
                      ? {
                          height: gridRows * (tileSize + GRID_GAP) - GRID_GAP,
                        }
                      : undefined
                  }
                >
                  {tileSize > 0 && (
                    <SortableGrid
                      count={assets.length + 1}
                      sortableMax={assets.length}
                      columns={columns}
                      itemSize={tileSize}
                      gap={GRID_GAP}
                      resetSignal={order}
                      disabled={picking}
                      scrollable={false}
                      externalScroll={externalScroll}
                      onChange={indices => {
                        sortedIndices.current = indices;
                      }}
                      renderComponent={{
                        component: CarouselDraftTile,
                        props: {
                          assets,
                          size: tileSize,
                          onAdd: pick,
                          picking,
                          onRemove: (id: string) =>
                            changeAssets(current =>
                              current.filter(asset => asset.id !== id),
                            ),
                          onEdit: (asset: CarouselDraftAsset) =>
                            navigation.push(CAROUSEL_STEP.EDIT, { asset }),
                        },
                      }}
                    />
                  )}
                </View>
                {sourceControls}
              </View>
            );
            const footer = (
              <AppButton
                fullWidth
                disabled={picking || !assets.length}
                onPress={() => {
                  if (assets.length)
                    onSubmit(createCarouselDraftNode(getOrderedAssets()));
                }}
              >
                {node
                  ? t('Update')
                  : t('event:InsertCarouselImages', {
                      count: assets.length,
                    })}
              </AppButton>
            );
            if (renderMediaPicker) {
              return renderMediaPicker({
                selected: assets,
                onToggle: asset =>
                  changeAssets(current => {
                    const key = carouselAssetKey(asset);
                    return current.some(
                      candidate => carouselAssetKey(candidate) === key,
                    )
                      ? current.filter(
                          candidate => carouselAssetKey(candidate) !== key,
                        )
                      : [...current, asset];
                  }),
                externalScroll,
                renderHeader,
                footer,
                picking,
              });
            }
            return (
              <StackScreenContainer
                container={Animated.ScrollView}
                containerProps={{
                  ref: scrollViewRef,
                  onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
                    viewportHeight.set(nativeEvent.layout.height),
                  onContentSizeChange: (_width: number, height: number) =>
                    contentHeight.set(height),
                }}
                footer={footer}
                footerBorder
              >
                {renderHeader()}
              </StackScreenContainer>
            );
          }}
        </Stack.Screen>
        <Stack.Screen name={CAROUSEL_STEP.EDIT}>
          {({ navigation, route }) => {
            const details = {
              asset: route.params.asset,
              getRootBlockInstances,
              onSave: (updated: CarouselDraftAsset) => {
                setAssets(current =>
                  current.map(asset =>
                    asset.id === updated.id ? updated : asset,
                  ),
                );
                navigation.goBack();
              },
            };
            return renderImageDetails ? (
              renderImageDetails(details)
            ) : (
              <CarouselImageDetails {...details} />
            );
          }}
        </Stack.Screen>
      </Stack.Navigator>
    </StackDrawer>
  );
}

function CarouselDraftTile({
  index,
  Handle,
  assets,
  size,
  onAdd,
  picking,
  onRemove,
  onEdit,
}: SortableGridInjectedProps & {
  assets: CarouselDraftAsset[];
  size: number;
  onAdd: () => void;
  picking: boolean;
  onRemove: (id: string) => void;
  onEdit: (asset: CarouselDraftAsset) => void;
}) {
  const { t } = useTranslation();
  if (index === assets.length) {
    return (
      <AddPhotoGridItem
        size={size}
        label={t('Upload')}
        onPress={onAdd}
        disabled={picking}
      />
    );
  }
  const asset = assets[index];
  return (
    <View style={styles.tile}>
      <AppImage source={{ uri: asset.src }} width={size} height={size} />
      <View style={styles.tileTop}>
        <AppIconButton
          icon={EditLineIcon}
          size="sm"
          variant="contained"
          accessibilityLabel={t('event:EditImage')}
          onPress={() => onEdit(asset)}
        />
        <AppIconButton
          icon={CloseLineIcon}
          size="sm"
          variant="contained"
          accessibilityLabel={t('Remove')}
          onPress={() => onRemove(asset.id)}
        />
      </View>
      <View style={styles.handle}>
        <Handle>
          <View style={styles.handleBackground}>
            <AppIcon Icon={MoveIcon} size={18} color={colors.shades[900]} />
          </View>
        </Handle>
      </View>
    </View>
  );
}

// Web origin/release: lexical/post/plugin/toolbar/menus/insert/hooks/useInsertMediaCarouselElement.tsx:8-23.
export function createMediaCarouselInsertOption(
  options?: CarouselDrawerOptions,
): WidgetInsertDefinition<RichTextNode> {
  return {
    key: 'media-carousel',
    group: 'tools',
    order: 30,
    description: 'Insert a media carousel',
    devOnly: false,
    selectAfterInsert: true,
    icon: ImageCarouselLineSvg,
    label: 'Image carousel',
    renderInsertDrawer: props => (
      <MediaCarouselInsertDrawer {...props} {...options} />
    ),
    createBlock: sourceNode => {
      const id = generateId();
      return {
        id,
        widgetKey: 'media-carousel',
        data: { sourceNode: { ...sourceNode, id } },
      };
    },
  };
}

const styles = StyleSheet.create({
  selectionHeader: { gap: sizes.sm, marginBottom: sizes.md },
  tile: { borderRadius: 8, overflow: 'hidden' },
  tileTop: {
    position: 'absolute',
    top: 4,
    left: 4,
    right: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  handle: { position: 'absolute', bottom: 4, right: 4 },
  handleBackground: {
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.white.a100,
  },
});
