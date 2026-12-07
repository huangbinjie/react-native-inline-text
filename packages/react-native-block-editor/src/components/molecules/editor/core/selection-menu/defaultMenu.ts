/**
 * Shared line insertion submenu and optional delete action.
 * @author Bin Huang
 * @date 2026-10-08
 */
import InsertParagraphAboveSvg from "../../../../../assets/svgs/icons/editor/insert_paragraph_above_line.svg";
import InsertParagraphBelowSvg from "../../../../../assets/svgs/icons/editor/insert_paragraph_below_line.svg";
import Delete2LineSvg from "../../../../../assets/svgs/icons/system/delete_2_line.svg";

import type { WidgetMenuContext, WidgetMenuItem } from './types';

interface DefaultSelectionMenuOptions {
  /** Adds a divider before the built-in action group when custom items precede it. */
  separatorBefore?: boolean;
}

export function getDefaultSelectionMenu(
  context: Pick<
    WidgetMenuContext,
    'canRemove' | 't' | 'remove' | 'insertLineAbove' | 'insertLineBelow'
  >,
  options: DefaultSelectionMenuOptions = {},
): WidgetMenuItem[] {
  const lines: WidgetMenuItem[] = [];
  if (context.insertLineAbove)
    lines.push({
      key: 'add-line-above',
      label: context.t('event:AddLineAbove'),
      // Web: apps/web-common/components-ui/lexical/post/plugin/toolbar/menus/insert/newLine/InsertLineAboveMenuItem.tsx:31-36.
      icon: InsertParagraphAboveSvg,
      onPress: context.insertLineAbove,
    });
  if (context.insertLineBelow)
    lines.push({
      key: 'add-line-below',
      label: context.t('event:AddLineBelow'),
      // Web: apps/web-common/components-ui/lexical/post/plugin/toolbar/menus/insert/newLine/InsertLineBelowMenuItem.tsx:31-36.
      icon: InsertParagraphBelowSvg,
      onPress: context.insertLineBelow,
    });
  const items: WidgetMenuItem[] = [];
  if (lines.length)
    items.push({
      key: 'add-line',
      label: context.t('event:AddLine'),
      separatorBefore: options.separatorBefore,
      children: lines,
    });
  if (context.canRemove)
    items.push({
      key: 'delete',
      label: context.t('event:DeleteBlock'),
      // Web: apps/web-common/components-ui/lexical/post/plugin/eventInfoBanner/float/DeletePostEventInfoBanner.tsx:35-39.
      icon: Delete2LineSvg,
      destructive: true,
      separatorBefore: lines.length > 0 || options.separatorBefore === true,
      onPress: () => {
        context.remove();
      },
    });
  return items;
}
