/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Media-owned upload and save preparation using the generic widget lifecycle.
 */
import { useBoolean } from 'ahooks';
import { useRef } from 'react';

import { useRtePrepareSave, useRteWidget } from '../../editor/runtime';
import type { RichTextNode } from '../../editor/types';
import { useRteMediaUpload } from './RteMediaUploadProvider';

export function usePrepareMediaSave<
  TData extends {
    url: string;
    baseWidth?: number;
    baseHeight?: number;
  },
>(isVideo: boolean): boolean {
  const upload = useRteMediaUpload();
  const [loading, { set: setLoading }] = useBoolean(false);
  const { edit } = useRteWidget<RichTextNode, TData>();
  const inFlight = useRef<{
    uri: string;
    promise: ReturnType<typeof upload>;
  } | null>(null);
  useRtePrepareSave(async () => {
    if (!edit) return;
    for (;;) {
      const uri = edit.getData()?.url;
      if (!uri || /^https?:\/\//i.test(uri)) return;
      if (inFlight.current?.uri !== uri) {
        const promise = upload({
          uri,
          kind: isVideo ? 'video' : 'image',
        }).finally(() => {
          if (inFlight.current?.promise !== promise) return;
          inFlight.current = null;
          setLoading(false);
        });
        inFlight.current = { uri, promise };
        setLoading(true);
      }
      const uploaded = await inFlight.current.promise;
      // Replacement while saving requires the new asset, not this result.
      if (edit.getData()?.url !== uri) continue;
      edit.updateData(
        current => ({
          ...current,
          url: uploaded.url,
          baseWidth: uploaded.width,
          baseHeight: uploaded.height,
        }),
        { skipHistory: true },
      );
      return;
    }
  });
  return loading;
}
