/**
 * @author 黄斌杰
 * @date 2026-11-19
 * @description Select, edit and reorder images within a carousel in the document.
 */
import { isEqual } from 'es-toolkit';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useNativeGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedRef,
  useScrollOffset,
} from 'react-native-reanimated';

import EditIcon from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import DeleteIcon from "../../../../../assets/svgs/icons/system/delete_2_line.svg";
import { AppDrawer } from "../../../app-drawer/AppDrawer";
import { useEditorActions } from "../../../editor/core/context/EditorCommandsContext";
import {
  type RteBusinessWidgetData,
  RteSelectionFrame,
  SortableBlockList,
  WIDGET_CONTROL,
  type WidgetMenuContext,
  useRteEditContext,
  useRteSelectTarget,
  useRteWidget,
} from "../../../editor/runtime";

import {
  CarouselImageDetails,
  type CarouselImageDetailsProps,
  type RenderCarouselImageDetails,
} from './CarouselImageDetails';
import { MediaCarouselItemView } from './MediaCarouselItemView';
import {
  getCarouselItemId,
  readCarouselItemDraft,
  writeCarouselItemDraft,
} from './mediaCarouselDraft';
import {
  MEDIA_CAROUSEL_GAP,
  type MediaCarouselItem,
} from './mediaCarouselRendering';

// Web origin/release: lexical/post/nodes/mediaCarousel/view/
// PostMediaCarouselEditReadView.tsx:68-119 and PostMediaCarouselEditView.tsx:98-133.
export function MediaCarouselEditStrip({
  items,
  width,
  height,
  renderImageDetails,
}: {
  items: MediaCarouselItem[];
  width: number;
  height: number;
  renderImageDetails?: RenderCarouselImageDetails;
}) {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const { path } = useRteWidget();
  const selectTarget = useRteSelectTarget();
  const ref = useAnimatedRef<ScrollViewInstance>();
  const offset = useScrollOffset(ref);
  const gesture = useNativeGesture(SCROLL_GESTURE_CONFIG);
  const horizontalViewport = useMemo(
    () => ({ ref, offset, gesture }),
    [ref, offset, gesture],
  );
  const data = items.map(item => ({ id: getCarouselItemId(item), item }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        scrollEventThrottle={16}
        style={{ height }}
        testID="media-carousel-list"
      >
        <SortableBlockList
          layout="grid"
          horizontalViewport={horizontalViewport}
          gap={MEDIA_CAROUSEL_GAP}
          style={[
            styles.strip,
            {
              width:
                data.length * width +
                Math.max(0, data.length - 1) * MEDIA_CAROUSEL_GAP,
            },
          ]}
          getItemStyle={() => ({ width, height, flexShrink: 0 })}
          data={data}
          canDrag={() => items.length > 1}
          handleOnly={() => true}
          onDrop={(id, delta) =>
            edit.updateData(current => {
              const media = (current.sourceNode.media ??
                []) as MediaCarouselItem[];
              const from = media.findIndex(
                item => getCarouselItemId(item) === id,
              );
              const to = from + delta;
              if (from < 0 || delta === 0 || to < 0 || to >= media.length)
                return current;
              const next = [...media];
              const [item] = next.splice(from, 1);
              next.splice(to, 0, item);
              return {
                ...current,
                sourceNode: { ...current.sourceNode, media: next },
              };
            })
          }
          onDragEnd={id =>
            selectTarget?.(String(path[0]), JSON.stringify([...path, id]))
          }
          renderItem={({ id, item }) => (
            <CarouselEditImage
              id={id}
              item={item}
              width={width}
              height={height}
              canDrag={items.length > 1}
              renderImageDetails={renderImageDetails}
            />
          )}
        />
      </Animated.ScrollView>
    </GestureDetector>
  );
}

function CarouselEditImage({
  id,
  item,
  width,
  height,
  canDrag,
  renderImageDetails,
}: {
  id: string;
  item: MediaCarouselItem;
  width: number;
  height: number;
  canDrag: boolean;
  renderImageDetails?: RenderCarouselImageDetails;
}) {
  const { t } = useTranslation();
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const { path } = useRteWidget();
  const { getRootBlockInstances } = useEditorActions();
  const selectTarget = useRteSelectTarget();
  const ownerId = String(path[0]);
  const remove = () => {
    const removed = edit.updateData(current => {
      const previous = (current.sourceNode.media ?? []) as MediaCarouselItem[];
      const media = previous.filter(image => getCarouselItemId(image) !== id);
      if (previous.length === media.length) return current;
      return {
        ...current,
        sourceNode: {
          ...current.sourceNode,
          media,
          ...(media.length === 2 ? { overrideCarousel: true } : {}),
        },
      };
    });
    if (removed)
      selectTarget?.(
        ownerId,
        path.length === 1 ? ownerId : JSON.stringify(path),
      );
    return removed;
  };
  const context: WidgetMenuContext<MediaCarouselItem> = {
    t,
    blockId: edit.runtime.blockId,
    canRemove: true,
    closeMenu: () => {},
    getData: () => {
      const media = (edit.getData()?.sourceNode.media ??
        []) as MediaCarouselItem[];
      return media.find(image => getCarouselItemId(image) === id);
    },
    updateData: update =>
      edit.updateData(current => {
        const media = (current.sourceNode.media ?? []) as MediaCarouselItem[];
        const index = media.findIndex(image => getCarouselItemId(image) === id);
        if (index < 0) return current;
        const next = update(media[index]);
        if (isEqual(next, media[index])) return current;
        const updated = [...media];
        updated[index] = next;
        return {
          ...current,
          sourceNode: { ...current.sourceNode, media: updated },
        };
      }),
    remove,
  };
  return (
    <View testID="media-carousel-item" style={{ width, height }}>
      <RteSelectionFrame
        ownerId={ownerId}
        selectionKey={JSON.stringify([...path, id])}
        context={context}
        controls={{
          topLeft: canDrag && WIDGET_CONTROL.DRAG,
          bottomLeft: WIDGET_CONTROL.MENU,
          bottomRight: {
            icon: DeleteIcon,
            destructive: true,
            label: t('event:DeleteImage'),
            onPress: remove,
          },
        }}
        menu={({ presentDrawer, getData, updateData }) => [
          {
            key: 'edit-image',
            label: t('event:EditImage'),
            icon: EditIcon,
            onPress: () => {
              const current = getData();
              if (!current) return;
              presentDrawer?.(({ visible, onClose }) => {
                const details = {
                  asset: readCarouselItemDraft(current),
                  getRootBlockInstances,
                  onSave: (asset: CarouselImageDetailsProps['asset']) => {
                    updateData(latest =>
                      writeCarouselItemDraft({ ...asset, original: latest }),
                    );
                    onClose();
                  },
                };
                return (
                  <AppDrawer
                    visible={visible}
                    onClose={onClose}
                    title={t('event:EditImage')}
                    height="90%"
                    containerProps={{ style: styles.drawerBody }}
                  >
                    {renderImageDetails ? (
                      renderImageDetails(details)
                    ) : (
                      <CarouselImageDetails {...details} />
                    )}
                  </AppDrawer>
                );
              });
            },
          },
          {
            key: 'delete-image',
            label: t('event:DeleteImage'),
            icon: DeleteIcon,
            destructive: true,
            onPress: () => {
              remove();
            },
          },
        ]}
      >
        <MediaCarouselItemView item={item} width={width} height={height} />
      </RteSelectionFrame>
    </View>
  );
}

const SCROLL_GESTURE_CONFIG = {};
const styles = StyleSheet.create({
  strip: { flexWrap: 'nowrap' },
  drawerBody: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
});
