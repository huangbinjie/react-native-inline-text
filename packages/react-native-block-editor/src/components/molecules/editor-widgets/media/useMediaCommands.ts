/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default media insertion composed from the generic picker and async block insertion.
 */
import { useBoolean, useMemoizedFn } from 'ahooks';
import { useRef } from 'react';

import { useRteError } from '../../editor/RteErrorProvider';
import type { EditorBlock } from '../../editor/edit/types';
import { pickMedia } from '../../editor/utils/mediaPicker';
import { createImageBlock, createVideoBlock } from './mediaBlockFactory';

export function useMediaCommands({
  insertAsync,
}: {
  insertAsync?: (produce: () => Promise<EditorBlock[]>) => Promise<void>;
}) {
  const showError = useRteError();
  const [isPicking, { set: setPicking }] = useBoolean(false);
  const pending = useRef<Promise<void> | null>(null);
  const pickAndInsertMedia = useMemoizedFn(async () => {
    if (pending.current) return pending.current;
    if (!insertAsync) return;
    const task = (async () => {
      setPicking(true);
      try {
        await insertAsync(async () => {
          const asset = await pickMedia();
          if (!asset) return [];
          const create = asset.type?.startsWith('video/')
            ? createVideoBlock
            : createImageBlock;
          return [
            create(asset.uri, '', {
              baseHeight: asset.height,
              baseWidth: asset.width,
              position: 'center',
              width: '100%',
            }),
          ];
        });
      } catch {
        showError({
          title: 'Upload media',
          description: 'Failed to choose media.',
        });
      } finally {
        setPicking(false);
      }
    })();
    pending.current = task;
    try {
      await task;
    } finally {
      pending.current = null;
    }
  });
  return { isPicking, pickAndInsertMedia };
}
