/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Read-only source widgets prepare their own assets without exposing fields to core.
 */
import { useRteWidgetRegistry } from '../../editor/core/context/RteHostContext';
import { useRtePrepareSave, useRteWidget } from '../../editor/runtime';
import type { RichTextNode } from '../../editor/types';
import { useRteMediaUpload } from './RteMediaUploadProvider';
import { encodeVideo } from './mediaSerialization';
import {
  applySourceMedia,
  collectSourceMedia,
  sourceMediaKey,
} from './sourceMediaSave';
import type { EditorVideoBlockData } from './types';

export function usePrepareSourceMediaSave() {
  const upload = useRteMediaUpload();
  const registry = useRteWidgetRegistry();
  const { edit } = useRteWidget<RichTextNode, { sourceNode: RichTextNode }>();
  return useRtePrepareSave(async () => {
    if (!edit) return;
    const data = edit.getData();
    if (!data) return;
    const assets = collectSourceMedia(data.sourceNode);
    if (!assets.length) return;
    const encodePreparedVideo =
      registry.getByKey<EditorVideoBlockData, RichTextNode>('video')?.encode ??
      encodeVideo;
    const results = new Map(
      await Promise.all(
        assets.map(
          async asset =>
            [
              sourceMediaKey(asset.uri, asset.video),
              await upload({
                uri: asset.uri,
                kind: asset.video ? 'video' : 'image',
              }),
            ] as const,
        ),
      ),
    );
    edit.updateData(
      current => ({
        ...current,
        sourceNode: applySourceMedia(
          current.sourceNode,
          results,
          encodePreparedVideo,
        ),
      }),
      { skipHistory: true },
    );
  });
}
