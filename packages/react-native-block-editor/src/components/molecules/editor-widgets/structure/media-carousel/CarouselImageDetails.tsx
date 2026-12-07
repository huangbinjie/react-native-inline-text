/**
 * @author 黄斌杰
 * @date 2026-12-04
 * @description Edit image descriptions and ordinary web links in the default carousel.
 */
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { AppButton } from "../../../../atoms/ui/AppButton";
import { AppImage } from "../../../../atoms/ui/AppImage";
import { AppTextInput } from "../../../../atoms/ui/AppTextInput";
import { StackScreenContainer } from "../../../app-drawer/stack/StackScreenContainer";
import { FormKeyboardAwareScrollView } from "../../../form/FormKeyboardAwareScrollView";
import { sizes } from "../../../../../themes/appTheme";

import type { WidgetMenuContext } from '../../../editor/runtime';
import { sanitizeUrl } from '../../../editor/utils/common';
import {
  CAROUSEL_LINK_ACTION,
  isOrdinaryCarouselLink,
  readCarouselLinkUrl,
} from './carouselLink';
import type { CarouselDraftAsset } from './mediaCarouselDraft';

export interface CarouselImageDetailsProps {
  asset: CarouselDraftAsset;
  onSave: (updated: CarouselDraftAsset) => void;
  getRootBlockInstances?: WidgetMenuContext<unknown>['getRootBlockInstances'];
}
export type RenderCarouselImageDetails = (
  props: CarouselImageDetailsProps,
) => ReactNode;

export function CarouselImageDetails({
  asset,
  onSave,
}: CarouselImageDetailsProps) {
  const { t } = useTranslation();
  const [altText, setAltText] = useState(asset.altText ?? '');
  const initialUrl = asset.link ? readCarouselLinkUrl(asset.link) : '';
  const [url, setUrl] = useState(initialUrl);
  const editUrl = !asset.link || isOrdinaryCarouselLink(asset.link);
  const nextUrl = url.trim();
  const changedLink = editUrl && nextUrl !== initialUrl;
  const invalid = changedLink && !!nextUrl && sanitizeUrl(nextUrl) === '#';

  return (
    <StackScreenContainer
      container={FormKeyboardAwareScrollView}
      containerProps={{ contentContainerStyle: styles.fields }}
      footer={
        <AppButton
          fullWidth
          disabled={invalid}
          onPress={() =>
            onSave({
              ...asset,
              ...(altText !== (asset.altText ?? '') && { altText }),
              ...(changedLink && {
                link: {
                  ...asset.link,
                  action: nextUrl
                    ? CAROUSEL_LINK_ACTION.URL
                    : CAROUSEL_LINK_ACTION.NONE,
                  url: nextUrl,
                },
              }),
            })
          }
        >
          {t('Update')}
        </AppButton>
      }
      footerBorder
    >
      <AppImage source={{ uri: asset.src }} height={180} resizeMode="contain" />
      <AppTextInput
        label={t('event:AltText')}
        accessibilityLabel={t('event:AltText')}
        value={altText}
        onChangeText={setAltText}
      />
      {editUrl && (
        <AppTextInput
          label="URL"
          accessibilityLabel="URL"
          value={url}
          onChangeText={setUrl}
          autoCapitalize="none"
          keyboardType="url"
        />
      )}
    </StackScreenContainer>
  );
}

const styles = StyleSheet.create({ fields: { gap: sizes.sm } });
