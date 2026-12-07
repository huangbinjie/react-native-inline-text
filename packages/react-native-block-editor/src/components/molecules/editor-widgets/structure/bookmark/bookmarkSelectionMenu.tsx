import EditSvg from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import {
  type RteBusinessWidgetData,
  type WidgetMenuContext,
  type WidgetMenuItem,
  getDefaultSelectionMenu,
} from "../../../editor/runtime";
import type { RichTextNode } from "../../../editor/types";

import { BookmarkEditDrawer } from './BookmarkEditDrawer';

export const BOOKMARK_TYPE = 'bookmark';

export function getBookmarkSelectionMenu<T extends RteBusinessWidgetData>(
  context: WidgetMenuContext<T>,
): WidgetMenuItem[] {
  return [
    {
      key: 'edit-bookmark',
      icon: EditSvg,
      label: 'Edit bookmark',
      onPress: () => {
        const sourceNode = context.getData()?.sourceNode;
        if (!sourceNode || !context.presentDrawer) return;
        context.presentDrawer(drawerProps => (
          <BookmarkEditDrawer
            {...drawerProps}
            session={{
              hash: typeof sourceNode.hash === 'string' ? sourceNode.hash : '',
              update: hash =>
                context.updateData(current => ({
                  ...current,
                  sourceNode: { ...current.sourceNode, hash },
                })),
            }}
          />
        ));
      },
    },
    ...getDefaultSelectionMenu(context, { separatorBefore: true }),
  ];
}

function getOnlyBookmark(node?: RichTextNode) {
  const children = node?.children;
  if (children?.length === 1 && children[0].type === BOOKMARK_TYPE)
    return children[0];
}

/** The paragraph owns sorting; its sole bookmark owns the anchor details. */
export function getBookmarkParagraphSelectionMenu(
  context: WidgetMenuContext<RteBusinessWidgetData>,
): WidgetMenuItem[] {
  const getData = () => {
    const sourceNode = getOnlyBookmark(context.getData()?.sourceNode);
    return sourceNode ? { sourceNode } : undefined;
  };
  if (!getData()) return getDefaultSelectionMenu(context);

  return getBookmarkSelectionMenu({
    ...context,
    getData,
    updateData: updater =>
      context.updateData(current => {
        const bookmark = getOnlyBookmark(current.sourceNode);
        if (!bookmark) return current;
        const { sourceNode } = updater({ sourceNode: bookmark });
        return {
          ...current,
          sourceNode: { ...current.sourceNode, children: [sourceNode] },
        };
      }),
  });
}
