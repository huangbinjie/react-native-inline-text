/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Carousel-owned preparation for assets held in its private media array.
 */
import {
  type RteBusinessWidgetData,
  useRtePrepareSave,
  useRteWidget,
} from '../../../editor/runtime';
import type { RichTextNode } from '../../../editor/types';
import { useRteMediaUpload } from '../../media/RteMediaUploadProvider';
import type { MediaCarouselItem } from './mediaCarouselRendering';

export function usePrepareCarouselSave() {
  const upload = useRteMediaUpload();
  const { edit } = useRteWidget<RichTextNode, RteBusinessWidgetData>();
  useRtePrepareSave(async () => {
    if (!edit) return;
    const data = edit.getData();
    if (!data) return;
    const items = (data.sourceNode.media ?? []) as MediaCarouselItem[];
    const local = items.flatMap(item => {
      const uri = item.mediaSrc ?? item.src;
      return uri && !/^https?:\/\//i.test(uri) ? [{ uri, item }] : [];
    });
    if (!local.length) return;
    const uploaded = new Map(
      await Promise.all(
        local.map(
          async ({ item, uri }) =>
            [
              uri,
              await upload({
                uri,
                kind: item.mediaType === 'VIDEO' ? 'video' : 'image',
              }),
            ] as const,
        ),
      ),
    );
    edit.updateData(
      current => ({
        ...current,
        sourceNode: {
          ...current.sourceNode,
          media: ((current.sourceNode.media ?? []) as MediaCarouselItem[]).map(
            item => {
              const uri = item.mediaSrc ?? item.src ?? '';
              const result = uploaded.get(uri);
              return result
                ? {
                    ...item,
                    src: result.url,
                    mediaSrc: result.url,
                    ...((item.mediaCoverSrc ?? item.imageSrc) === uri && {
                      mediaCoverSrc: result.url,
                      imageSrc: result.url,
                    }),
                    mediaWidth: result.width,
                    mediaHeight: result.height,
                    width: result.width,
                    height: result.height,
                  }
                : item;
            },
          ),
        },
      }),
      { skipHistory: true },
    );
  });
}
