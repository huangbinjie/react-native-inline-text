import EditSvg from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import {
  type RteBusinessWidgetData,
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";

import { CollapsibleEditDrawer } from './CollapsibleEditDrawer';
import { resolveCollapsibleDividerColor } from './collapsibleRendering';

export function getCollapsibleSelectionMenu(
  context: WidgetMenuContext<RteBusinessWidgetData>,
): WidgetMenuItem[] {
  return [
    {
      key: 'edit-collapsible',
      icon: EditSvg,
      label: context.t('event:EditCollapsible'),
      onPress: () => {
        const sourceNode = context.getData()?.sourceNode;
        if (!sourceNode || !context.presentDrawer) return;
        context.presentDrawer(drawerProps => (
          <CollapsibleEditDrawer
            {...drawerProps}
            session={{
              buttonType:
                typeof sourceNode.buttonType === 'string'
                  ? sourceNode.buttonType
                  : undefined,
              showDivider: sourceNode.showDivider !== false,
              dividerColor: resolveCollapsibleDividerColor(sourceNode),
              update: (buttonType, showDivider, dividerColor) =>
                context.updateData(current => ({
                  ...current,
                  sourceNode: {
                    ...current.sourceNode,
                    buttonType,
                    showDivider,
                    dividerColor,
                    version: Math.max(2, current.sourceNode.version || 1),
                  },
                })),
            }}
          />
        ));
      },
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}
