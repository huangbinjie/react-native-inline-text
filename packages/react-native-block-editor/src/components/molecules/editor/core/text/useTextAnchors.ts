/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Inline bookmarks scroll to their owning native input region.
 */
import { useWidgetRegistry } from '../context/EditorBlockRegistryContext';
import { useRteAnchor } from '../context/useRteAnchor';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import type { EditorTextRun } from './types';

export function collectTextAnchorIds(
  runs: readonly EditorTextRun[],
  registry: WidgetRegistry,
  includeViewComponents = true,
) {
  const ids = new Set<string>();
  for (const run of runs) {
    for (const { sourceNode, anchorIds } of run.inlineContainers ?? []) {
      if (
        !includeViewComponents &&
        registry.getViewByWireType(sourceNode.type ?? '', sourceNode)?.component
      )
        continue;
      for (const id of anchorIds ?? []) ids.add(id);
    }
  }
  return [...ids];
}

export function useTextAnchors(runs: readonly EditorTextRun[]) {
  const widgetRegistry = useWidgetRegistry();
  return useRteAnchor(collectTextAnchorIds(runs, widgetRegistry));
}
