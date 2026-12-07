/**
 * Media-owned size menu declarations. The host renders every dropdown.
 * @author Bin Huang
 * @date 2026-10-08
 */
import EditSvg from "../../../../assets/svgs/icons/editor/pencil_line.svg";
import { MEDIA_SIZE_PRESETS } from "./mediaSizePresets";
import { getDefaultSelectionMenu } from "../../editor/core/selection-menu/defaultMenu";
import type {
  WidgetMenuContext,
  WidgetMenuItem,
} from "../../editor/core/selection-menu/types";

import { openMediaEditDrawer } from './openMediaEditDrawer';
import type { EditorImageBlockData, EditorVideoBlockData } from './types';

export function getMediaSelectionMenu(
  context: WidgetMenuContext<EditorImageBlockData | EditorVideoBlockData>,
  kind: 'image' | 'video' = 'image',
  extraItems: readonly WidgetMenuItem[] = [],
): WidgetMenuItem[] {
  const data = context.getData();
  // Web: apps/web-common/components-ui/lexical/plugin/media/float/
  // FloatingMediaSizeDropdown.tsx:48-59, 85-94 (origin/release).
  return [
    {
      key: 'edit',
      label: context.t('Edit'),
      icon: EditSvg,
      onPress: () => {
        openMediaEditDrawer(context, kind);
      },
    },
    {
      key: 'size',
      label: context.t('Size'),
      children: MEDIA_SIZE_PRESETS.map(({ value, labelKey }) => ({
        key: value,
        label: context.t(labelKey),
        checked: data?.width === value && data?.height === value,
        onPress: () => {
          context.updateData(current => ({
            ...current,
            width: value,
            height: value,
          }));
        },
      })),
    },
    ...extraItems,
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}
