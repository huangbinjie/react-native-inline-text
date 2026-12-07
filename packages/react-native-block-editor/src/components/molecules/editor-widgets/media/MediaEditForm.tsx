/**
 * Media edit drawer content; drafts commit only on Save.
 * @author Bin Huang
 * @date 2026-10-08
 */
import { useBoolean, useMemoizedFn } from 'ahooks';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { Asset } from 'react-native-image-picker';

import { AppButton } from "../../../atoms/ui/AppButton";
import { AppImage } from "../../../atoms/ui/AppImage";
import { AppTextInput } from "../../../atoms/ui/AppTextInput";
import { FooterButtons } from "../../footer/FooterButtons";
import { useScreenFooter } from "../../../templates/screenFooterAtoms";
import { sizes } from "../../../../themes/appTheme";

import { useRteError } from '../../editor/RteErrorProvider';
import { pickMedia } from '../../editor/runtime';
import type { EditorImageBlockData, EditorVideoBlockData } from './types';

export type MediaEditData = EditorImageBlockData | EditorVideoBlockData;
export type MediaEditPatch = Partial<
  Pick<MediaEditData, 'caption' | 'url' | 'baseWidth' | 'baseHeight'>
>;

interface MediaEditFormProps {
  initialData: MediaEditData;
  kind: 'image' | 'video';
  onSave(patch: MediaEditPatch): void;
  onCancel(): void;
}

export function MediaEditForm({
  initialData,
  kind,
  onSave,
  onCancel,
}: MediaEditFormProps) {
  const { t } = useTranslation();
  const showError = useRteError();
  const { setFooter } = useScreenFooter();
  const [caption, setCaption] = useState(initialData.caption);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [isPicking, { set: setPicking }] = useBoolean(false);
  const pickingRef = useRef(false);

  const replace = useMemoizedFn(async () => {
    if (pickingRef.current) return;
    pickingRef.current = true;
    setPicking(true);
    try {
      const asset = await pickMedia({
        mediaType: kind === 'image' ? 'photo' : 'video',
      });
      if (asset) setAsset(asset);
    } catch {
      showError({
        title: t('error:OperationFailed', { defaultValue: 'Operation failed' }),
      });
    } finally {
      pickingRef.current = false;
      setPicking(false);
    }
  });

  const save = useMemoizedFn(() => {
    if (pickingRef.current) return;
    const patch: MediaEditPatch = {};
    if (caption !== initialData.caption) patch.caption = caption;
    if (asset?.uri)
      Object.assign(patch, {
        url: asset.uri,
        baseWidth: asset.width,
        baseHeight: asset.height,
      });
    onSave(patch);
  });

  useEffect(() => {
    setFooter(
      <FooterButtons
        secondaryText={t('Cancel')}
        onSecondaryPress={onCancel}
        disabled={isPicking}
        onPress={save}
      >
        {t('Save')}
      </FooterButtons>,
    );
  }, [setFooter, t, onCancel, isPicking, save]);

  return (
    <View style={styles.content}>
      {kind === 'image' ? (
        <AppImage
          source={{ uri: asset?.uri ?? initialData.url }}
          width={200}
          height={150}
          resizeMode="contain"
        />
      ) : null}
      <AppButton onPress={replace} loading={isPicking} disabled={isPicking}>
        {t('event:ReplaceMedia')}
      </AppButton>
      <AppTextInput
        label={t('event:AltText')}
        accessibilityLabel={t('event:AltText')}
        value={caption}
        onChangeText={setCaption}
        multiline
        mode="outlined"
      />
    </View>
  );
}

const styles = StyleSheet.create({ content: { gap: sizes.md } });
