/**
 * editor/utils/mediaPicker — 图片/视频选择器返回值的归一化工具。
 *
 * 把 react-native-image-picker 的 Asset 对象归一为 useUpload 期望的上传参数。
 *
 * Source-of-truth 在此文件。
 */
import type {
  ImageLibraryOptions,
  Asset as ImagePickerAsset,
} from 'react-native-image-picker';

import type { PickedMediaAsset } from '../core/registry/types';

/**
 * 把 image-picker 选中的 Asset 归一为 { fileName, type, uri }。
 * 缺少 uri 时返回 null。
 */
export function buildPickerAsset(asset?: ImagePickerAsset | null) {
  if (!asset?.uri) {
    return null;
  }

  return {
    fileName: asset.fileName,
    type: asset.type,
    uri: asset.uri,
  };
}

/** Open the native picker; widgets decide how the asset becomes document data. */
export async function pickMedia(
  options: ImageLibraryOptions = { mediaType: 'mixed' },
): Promise<PickedMediaAsset | null> {
  const [asset] = await pickMediaAssets({ ...options, selectionLimit: 1 });
  return asset ?? null;
}

export async function pickMediaAssets(
  options: ImageLibraryOptions,
): Promise<PickedMediaAsset[]> {
  // Load the native-only module when the capability is invoked, keeping view/codec imports platform-neutral.
  const { launchImageLibrary } =
    require('react-native-image-picker') as typeof import('react-native-image-picker');
  const result = await launchImageLibrary({
    assetRepresentationMode: 'current',
    includeBase64: false,
    selectionLimit: 1,
    ...options,
  });
  if (result.didCancel) return [];
  if (result.errorCode)
    throw new Error(result.errorMessage ?? 'Failed to choose media.');
  const picked = (result.assets ?? []).flatMap(asset => {
    const media = buildPickerAsset(asset);
    return media
      ? [{ ...media, width: asset.width, height: asset.height }]
      : [];
  });
  if (!picked.length) throw new Error('Failed to choose media.');
  return picked;
}
