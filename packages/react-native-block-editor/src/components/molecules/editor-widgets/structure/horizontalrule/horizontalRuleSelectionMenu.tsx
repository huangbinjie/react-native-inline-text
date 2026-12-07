import PaintSvg from "../../../../../assets/svgs/icons/editor/paint_line.svg";
import {
  type RteBusinessWidgetData,
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";

import { HorizontalRuleEditDrawer } from './HorizontalRuleEditDrawer';

export function getHorizontalRuleSelectionMenu(
  context: WidgetMenuContext<RteBusinessWidgetData>,
): WidgetMenuItem[] {
  return [
    {
      key: 'edit-divider',
      icon: PaintSvg,
      label: 'Divider color',
      // Web origin/release: lexical/plugin/horizontalRule/float/HorizontalRuleColorMenu.tsx:36–78.
      onPress: () => {
        const sourceNode = context.getData()?.sourceNode;
        if (!sourceNode || !context.presentDrawer) return;
        context.presentDrawer(drawerProps => (
          <HorizontalRuleEditDrawer
            {...drawerProps}
            color={
              typeof sourceNode.color === 'string'
                ? sourceNode.color || null
                : null
            }
            onSave={color =>
              context.updateData(current => ({
                ...current,
                sourceNode: {
                  ...current.sourceNode,
                  color,
                },
              }))
            }
          />
        ));
      },
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}
