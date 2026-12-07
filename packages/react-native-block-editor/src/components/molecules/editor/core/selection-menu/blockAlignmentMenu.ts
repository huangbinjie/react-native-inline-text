/**
 * @author 黄斌杰
 * @date 2026-12-02
 * @description Position options for resizable RTE block widgets.
 */
import WrapLeftSvg from "../../../../../assets/svgs/icons/design/align_left_2_line.svg";
import WrapRightSvg from "../../../../../assets/svgs/icons/design/align_right_2_line.svg";
import AlignCenterSvg from "../../../../../assets/svgs/icons/editor/align_center_line.svg";
import AlignLeftSvg from "../../../../../assets/svgs/icons/editor/align_left_line.svg";
import AlignRightSvg from "../../../../../assets/svgs/icons/editor/align_right_line.svg";

import type { RichTextNode } from '../../types';
import {
  RTE_NODE_POSITION,
  type WidgetBlockAlignment,
  type WidgetMenuItem,
  type WidgetResize,
  type WidgetSelectionMenu,
} from './types';

// Web: lexical/plugin/toolbar/controls/constants/positionedNodeAlignmentOptions.ts:15-41.
const ALIGNMENT_OPTIONS = [
  {
    value: RTE_NODE_POSITION.LEFT,
    label: 'event:LeftAlign',
    icon: AlignLeftSvg,
  },
  {
    value: RTE_NODE_POSITION.CENTER,
    label: 'event:CenterAlign',
    icon: AlignCenterSvg,
  },
  {
    value: RTE_NODE_POSITION.RIGHT,
    label: 'event:RightAlign',
    icon: AlignRightSvg,
  },
  {
    value: RTE_NODE_POSITION.FLOAT_LEFT,
    label: 'event:WrapLeft',
    icon: WrapLeftSvg,
  },
  {
    value: RTE_NODE_POSITION.FLOAT_RIGHT,
    label: 'event:WrapRight',
    icon: WrapRightSvg,
  },
] as const;

const FRAME_POSITIONS = {
  'flex-start': RTE_NODE_POSITION.LEFT,
  center: RTE_NODE_POSITION.CENTER,
  'flex-end': RTE_NODE_POSITION.RIGHT,
} as const;

export function withBlockAlignment<TData>(
  menu: WidgetSelectionMenu<TData>,
  resize: WidgetResize<TData>,
  alignment: WidgetBlockAlignment<TData>,
  encode: (data: TData) => RichTextNode,
): WidgetSelectionMenu<TData> {
  return context => {
    const items = menu(context);
    const { contentWidth, getData, t, updateData } = context;
    const data = getData();
    if (data === undefined || !contentWidth) return items;
    const node = encode(data);
    const layout = resize.getLayout(node, contentWidth, data);
    // Web BlockNodeAlignmentDropdown.tsx:113-115 hides full-width alignment.
    if (!layout || layout.width >= contentWidth) return items;

    const position =
      (alignment.getPosition?.(data) ?? node.position) ||
      FRAME_POSITIONS[layout.alignSelf];
    const item: WidgetMenuItem = {
      key: 'alignment',
      label: t('Alignment'),
      icon: ALIGNMENT_OPTIONS.find(option => option.value === position)?.icon,
      children: ALIGNMENT_OPTIONS.map(({ value, label, icon }) => ({
        key: value,
        label: t(label),
        icon,
        checked: value === position,
        onPress: () => {
          updateData(current => alignment.applyPosition(current, value));
        },
      })),
    };
    const index = items.findIndex(action => action.key === 'edit') + 1;
    return [...items.slice(0, index), item, ...items.slice(index)];
  };
}
