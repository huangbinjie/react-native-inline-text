/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Bind a Widget's native anchor to the current document.
 */
import { useCallback, useLayoutEffect, useRef } from 'react';

import type { AnchorMeasure } from '../runtime/RteAnchors';
import { useRteAnchorReveal } from './RteAnchorRevealContext';
import { useOptionalRteHost, useRteHost } from './RteHostContext';

export function useRteAnchor(
  ids: readonly string[],
  measureRef?: { readonly current: AnchorMeasure | null },
) {
  const anchors = useOptionalRteHost()?.anchors;
  const reveal = useRteAnchorReveal();
  const node = useRef<AnchorMeasure | null>(null);
  const signature = JSON.stringify(ids);
  useLayoutEffect(() => {
    const target = measureRef ? measureRef.current : node.current;
    if (!target || !ids.length) return;
    const anchorIds: string[] = JSON.parse(signature);
    // reveal 为 undefined 时与省略该可选参数等价。
    return anchors?.register(anchorIds, target, reveal);
  });
  return useCallback((target: AnchorMeasure | null) => {
    node.current = target;
  }, []);
}

export function useRteNavigation() {
  const { anchors } = useRteHost();
  return {
    scrollToAnchor: (id: string) =>
      anchors?.scrollToAnchor(id) ?? Promise.resolve(false),
  };
}
