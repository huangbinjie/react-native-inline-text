/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default list layout scoped to the current editable child document.
 */
import React, { createContext, useContext, useMemo } from 'react';

import {
  type BlockRenderState,
  useBlockRenderState,
  useBlockRenderValue,
} from '../../editor/core/context/BlockRenderState';
import { useEditorBlocks } from '../../editor/core/context/EditorCommandsContext';
import {
  buildEditorListLayoutMetadata,
  getEditorTextBlockListLevel,
} from './listLayout';
import {
  formatOrderedListMarker,
  getListMarkerColumnWidth,
  getListMarkerDepth,
  getListRowIndent,
  getUnorderedListMarker,
} from './listMarkers';

type ListMarkerLayout = { index?: number; indent: number; width?: number };
const ListMarkers = createContext<BlockRenderState<ListMarkerLayout> | null>(
  null,
);

export function TextNodeScope({ children }: { children: React.ReactNode }) {
  const blocks = useEditorBlocks();
  const layout = useMemo(
    () =>
      buildEditorListLayoutMetadata(blocks, (block, index) => {
        const level = getEditorTextBlockListLevel(block);
        const depth = getListMarkerDepth(level);
        const marker =
          block.data.listType === 'number'
            ? formatOrderedListMarker(depth, index)
            : getUnorderedListMarker(depth);
        return {
          indent: getListRowIndent(level),
          width: getListMarkerColumnWidth(marker),
        };
      }),
    [blocks],
  );
  const markers = useMemo(
    () =>
      new Map(
        [...layout.listMarkerIndentByBlockId].map(([id, indent]) => [
          id,
          {
            index: layout.listIndexByBlockId.get(id),
            indent,
            width: layout.listMarkerWidthByBlockId.get(id),
          },
        ]),
      ),
    [layout],
  );
  const markerState = useBlockRenderState<ListMarkerLayout>(markers);
  return (
    <ListMarkers.Provider value={markerState}>{children}</ListMarkers.Provider>
  );
}

export function useListMarkerLayout(id: string) {
  return useBlockRenderValue(useContext(ListMarkers), id);
}
