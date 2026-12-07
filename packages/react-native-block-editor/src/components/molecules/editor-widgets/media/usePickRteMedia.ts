/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Pick device media for an RTE insertion draft.
 */
import { useBoolean, useLockFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import type { MediaType as PickerMediaType } from 'react-native-image-picker';

import { useRteError } from '../../editor/RteErrorProvider';
import { pickMediaAssets } from '../../editor/utils/mediaPicker';
import { MEDIA_TYPE, type MediaType } from './types';

export interface RteInsertAsset {
  id: string;
  src: string;
  mediaSrc?: string;
  mediaType: MediaType;
  productMediaId?: string;
  width?: number;
  height?: number;
  altText?: string;
}

export function usePickRteMedia(
  mediaType: PickerMediaType,
  onPick: (assets: RteInsertAsset[]) => void,
) {
  const { t } = useTranslation();
  const showError = useRteError();
  const [picking, { set: setPicking }] = useBoolean(false);
  const pick = useLockFn(async () => {
    setPicking(true);
    try {
      const assets = await pickMediaAssets({ mediaType, selectionLimit: 0 });
      if (assets.length)
        onPick(
          assets.map(asset => {
            const isVideo = asset.type?.startsWith('video/');
            return {
              id: asset.uri,
              src: isVideo ? '' : asset.uri,
              mediaSrc: asset.uri,
              mediaType: isVideo ? MEDIA_TYPE.VIDEO : MEDIA_TYPE.IMAGE,
              width: asset.width,
              height: asset.height,
              altText: asset.fileName,
            };
          }),
        );
    } catch {
      showError({
        title: t('event:UploadNewMedia', { defaultValue: 'Upload new media' }),
        description: t('error:ChooseMediaFailed', {
          defaultValue: 'Failed to choose media.',
        }),
      });
    } finally {
      setPicking(false);
    }
  });
  return { pick, picking };
}
