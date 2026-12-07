/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Paragraph-owned visibility rules, independent of business nodes.
 */
import type { WidgetViewProps } from '../../editor/runtime';
import type { RichTextNode } from '../../editor/types';

/** Match Lexical's <p><br /></p>, preserving explicit multi-line / whitespace content. */
export function isBlankParagraph(node: RichTextNode): boolean {
  const children = node.children ?? [];
  return (
    children.length === 0 ||
    (children.length === 1 &&
      ['br', 'break', 'line-break', 'linebreak'].includes(
        children[0].type ?? '',
      ))
  );
}

/** Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:1200-1209 */
export function shouldHideEmptyParagraph(
  currentBlock: WidgetViewProps['currentBlock'],
): boolean {
  const previous = currentBlock?.prev;
  if (!previous?.isDecorator) return false;
  if (previous.isEmpty === true) return true;
  if (previous.isEmpty !== false) return false;
  for (
    let following = currentBlock?.next;
    following;
    following = following.next
  ) {
    if (following.isDecorator && following.isEmpty !== true) return false;
  }
  return true;
}
