/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Carousel block Format menu and manage-images entry.
 */
import { isEqual } from 'es-toolkit';

import EditIcon from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import {
  type RteBusinessWidgetData,
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";

import {
  type CarouselDrawerOptions,
  MediaCarouselInsertDrawer,
} from './MediaCarouselInsertDrawer';
import {
  MEDIA_CAROUSEL_RATIO,
  type MediaCarouselItem,
} from './mediaCarouselRendering';

// Web origin/release: lexical/post/plugin/imageCarousel/float/
// FloatingMediaCarouselEditorToolbar.tsx:78-88 and controls/MediaCarouselLayoutControl.tsx:79-151.
export function getMediaCarouselSelectionMenu(
  context: WidgetMenuContext<RteBusinessWidgetData>,
  options?: CarouselDrawerOptions,
): WidgetMenuItem[] {
  const { t, presentDrawer } = context;
  const node = context.getData()?.sourceNode;
  const currentRatio = node?.aspectRatio ?? MEDIA_CAROUSEL_RATIO.SQUARE;
  const count = ((node?.media ?? []) as MediaCarouselItem[]).length;
  const ratioOptions: WidgetMenuItem[] = [
    { value: MEDIA_CAROUSEL_RATIO.SQUARE, label: '1:1' },
    { value: MEDIA_CAROUSEL_RATIO.PORTRAIT, label: '4:5' },
    { value: MEDIA_CAROUSEL_RATIO.WIDE, label: '16:9' },
  ].map(({ value, label }) => ({
    key: value,
    label,
    checked: currentRatio === value,
    onPress: () => {
      context.updateData(current =>
        current.sourceNode.aspectRatio === value
          ? current
          : {
              ...current,
              sourceNode: { ...current.sourceNode, aspectRatio: value },
            },
      );
    },
  }));
  if (count === 1 || count === 2) {
    ratioOptions.push({
      key: 'override-carousel',
      label: t(
        count === 1
          ? 'event:RenderASingleFullWidthImage'
          : 'event:RenderTwoImagesSideBySide',
      ),
      checked: node?.overrideCarousel === true,
      separatorBefore: true,
      onPress: () => {
        context.updateData(current => ({
          ...current,
          sourceNode: {
            ...current.sourceNode,
            overrideCarousel: !current.sourceNode.overrideCarousel,
          },
        }));
      },
    });
  }

  return [
    ...(presentDrawer
      ? [
          {
            key: 'manage-images',
            label: t('event:ManageImages'),
            icon: EditIcon,
            onPress: () => {
              const initial = context.getData()?.sourceNode;
              if (!initial) return;
              presentDrawer(props => (
                <MediaCarouselInsertDrawer
                  {...props}
                  {...options}
                  node={initial}
                  getRootBlockInstances={context.getRootBlockInstances}
                  onSubmit={draft => {
                    context.updateData(current => {
                      const previous = (current.sourceNode.media ??
                        []) as MediaCarouselItem[];
                      const media = draft.media as MediaCarouselItem[];
                      if (isEqual(previous, media)) return current;
                      return {
                        ...current,
                        sourceNode: {
                          ...current.sourceNode,
                          media,
                          // Web: imageCarousel/editor/hooks/useUpdateMediaCarouselItems.ts:14-23.
                          ...(previous.length !== media.length &&
                          media.length <= 2
                            ? { overrideCarousel: true }
                            : {}),
                        },
                      };
                    });
                    props.onClose();
                  }}
                />
              ));
            },
          } satisfies WidgetMenuItem,
        ]
      : []),
    {
      key: 'aspect-ratio',
      label: t('event:AspectRatio'),
      children: ratioOptions,
    },
    ...getDefaultSelectionMenu(context),
  ];
}
