/**
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Edit the bookmark owned by the focused text selection.
 */
import { useRtePresentDrawer } from "../../../editor/RtePortal";
import type { EditableRegionController } from "../../../editor/core/runtime/controllers";
import { splitRunsAroundRange } from "../../../editor/core/text/text-runs";
import type {
  EditorTextRun,
  EditorTextSelectionRange,
} from "../../../editor/core/text/types";
import { useRteBlurMenuInput } from "../../../editor/runtime";

import { BookmarkEditDrawer } from './BookmarkEditDrawer';

export function useInlineBookmarkEdit(
  handle: EditableRegionController | null,
  runs: EditorTextRun[] | undefined,
  selection: EditorTextSelectionRange | null,
) {
  const presentDrawer = useRtePresentDrawer();
  const blurMenuInput = useRteBlurMenuInput();
  if (!presentDrawer || !handle?.updateData || !runs || !selection) return;

  // A caret at the end of the bookmark still belongs to its preceding text.
  const range =
    selection.start === selection.end
      ? {
          start: Math.max(0, selection.start - 1),
          end: Math.max(1, selection.end),
        }
      : selection;
  const { selected } = splitRunsAroundRange(runs, range);
  const bookmark = [...(selected[0]?.inlineContainers ?? [])]
    .reverse()
    .find(
      container =>
        container.sourceNode.type === 'bookmark' &&
        selected.every(run =>
          run.inlineContainers?.some(item => item.key === container.key),
        ),
    );
  if (!bookmark) return;
  const { hash: initialHash, id } = bookmark.sourceNode;

  return () => {
    blurMenuInput?.();
    presentDrawer(props => (
      <BookmarkEditDrawer
        {...props}
        session={{
          hash: typeof initialHash === 'string' ? initialHash : (id ?? ''),
          update: hash => {
            const current = handle.getData();
            handle.updateData?.({
              runs: current.runs.map(run => {
                if (
                  !run.inlineContainers?.some(item => item.key === bookmark.key)
                )
                  return run;
                return {
                  ...run,
                  inlineContainers: run.inlineContainers.map(item =>
                    item.key === bookmark.key
                      ? {
                          ...item,
                          sourceNode: { ...item.sourceNode, hash },
                          anchorIds: item.sourceNode.id
                            ? [item.sourceNode.id, hash]
                            : [hash],
                        }
                      : item,
                  ),
                };
              }),
            });
          },
        }}
      />
    ));
  };
}
