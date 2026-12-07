/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Insert standalone images and videos from the device or a host media source.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import PhotoVideoLineSvg from "../../../../assets/svgs/icons/editor/photo_video_line.svg";
import { PhotoAlbumLineIcon } from "../../../atoms/icons/PhotoAlbumLineIcon";
import { Upload2LineIcon } from "../../../atoms/icons/Upload2LineIcon";
import { AppButton } from "../../../atoms/ui/AppButton";
import { Typography } from "../../../atoms/ui/Typography";
import { StackDrawer } from "../../app-drawer/stack/StackDrawer";
import { StackScreenContainer } from "../../app-drawer/stack/StackScreenContainer";
import { createDrawerStackNavigator } from "../../app-drawer/stack/createDrawerStackNavigator";
import type { WidgetInsertDefinition } from "../../editor/runtime";
import type { RichTextNode } from "../../editor/types";
import { colors, sizes } from "../../../../themes/appTheme";
import { brand } from "../../../../themes/designTheme";

import { generateId } from '../../editor/utils/random';
import { decodeImage, decodeVideo } from './mediaSerialization';
import { MEDIA_POSITION, MEDIA_TYPE } from './types';
import { type RteInsertAsset, usePickRteMedia } from './usePickRteMedia';

type InsertProps = Parameters<
  NonNullable<WidgetInsertDefinition<RichTextNode>['renderInsertDrawer']>
>[0];

interface AdditionalMediaSource {
  label: string;
  render(onConfirm: (assets: RteInsertAsset[]) => void): ReactNode;
}

const MEDIA_STEP = { SOURCE: 'source', ADDITIONAL: 'additional' } as const;
const Stack = createDrawerStackNavigator<{
  source: undefined;
  additional: undefined;
}>();
const OUTLINED_SOURCE_BUTTON = {
  fullWidth: true,
  variant: 'outlined',
  iconSize: 20,
  buttonColor: colors.white.a100,
  style: { height: 48 },
  theme: { colors: { outline: brand.primary } },
} as const;

// Web origin/release: lexical/post/plugin/media/editor/create/
// PostMediaCreateInsertStep.tsx:28-50, PostMediaUploadCta.tsx:64-105,
// PostMediaCreateProductStep.tsx:46-103. Each selection inserts an independent block.
function MediaInsertDrawer({
  additionalSource,
  onSubmit,
  ...restProps
}: InsertProps & { additionalSource?: AdditionalMediaSource }) {
  const { t } = useTranslation();
  const insert = ([first, ...rest]: RteInsertAsset[]) => {
    if (!first) return;
    const toNode = (asset: RteInsertAsset): RichTextNode => ({
      type: 'media',
      version: 2,
      mediaType: asset.mediaType,
      mediaSrc: asset.mediaSrc ?? asset.src,
      mediaCoverSrc: asset.src,
      productMediaId: asset.productMediaId,
      mediaWidth: asset.width,
      mediaHeight: asset.height,
      altText: asset.altText,
      mediaFit: 'fill',
      position: MEDIA_POSITION.CENTER,
      width: '100%',
      height: '100%',
    });
    onSubmit(toNode(first), ...rest.map(toNode));
  };
  const { pick, picking } = usePickRteMedia('mixed', insert);

  return (
    <StackDrawer
      {...restProps}
      title={route =>
        route?.name === MEDIA_STEP.ADDITIONAL && additionalSource
          ? additionalSource.label
          : t('event:InsertMedia')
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
        <Stack.Screen name={MEDIA_STEP.SOURCE}>
          {({ navigation }) => (
            <StackScreenContainer
              container={ScrollView}
              containerProps={{ style: styles.sources }}
            >
              <Typography align="center" weight={700}>
                {t('event:ImagesOrVideos')}
              </Typography>
              <AppButton
                {...OUTLINED_SOURCE_BUTTON}
                icon={Upload2LineIcon}
                loading={picking}
                disabled={picking}
                onPress={pick}
              >
                {t('event:UploadNewMedia')}
              </AppButton>
              {additionalSource && (
                <AppButton
                  {...OUTLINED_SOURCE_BUTTON}
                  icon={PhotoAlbumLineIcon}
                  disabled={picking}
                  onPress={() => navigation.push(MEDIA_STEP.ADDITIONAL)}
                >
                  {additionalSource.label}
                </AppButton>
              )}
            </StackScreenContainer>
          )}
        </Stack.Screen>
        {additionalSource && (
          <Stack.Screen name={MEDIA_STEP.ADDITIONAL}>
            {() => additionalSource.render(insert)}
          </Stack.Screen>
        )}
      </Stack.Navigator>
    </StackDrawer>
  );
}

// Web origin/release: lexical/post/plugin/toolbar/menus/insert/hooks/useInsertMediaMenu.tsx:8-19.
export function createMediaInsertOption(
  additionalSource?: AdditionalMediaSource,
): WidgetInsertDefinition<RichTextNode> {
  return {
    key: 'media',
    group: 'tools',
    order: 20,
    label: 'Images or videos',
    description: 'Insert images or videos',
    icon: PhotoVideoLineSvg,
    devOnly: false,
    renderInsertDrawer: props => (
      <MediaInsertDrawer {...props} additionalSource={additionalSource} />
    ),
    createBlock: source => {
      const id = generateId();
      const isVideo = source.mediaType === MEDIA_TYPE.VIDEO;
      const decode = isVideo ? decodeVideo : decodeImage;
      return {
        id,
        widgetKey: isVideo ? 'video' : 'image',
        data: decode({ ...source, id }),
      };
    },
  };
}

const styles = StyleSheet.create({
  sources: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: sizes.sm,
    paddingBottom: sizes.md,
  },
});
