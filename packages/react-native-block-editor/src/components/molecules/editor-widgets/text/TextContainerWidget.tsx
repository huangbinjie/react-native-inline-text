/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Edit mixed paragraph children in the existing shared block scope.
 */
import React, { useState } from 'react';

import { EditorBlockContent } from '../../editor/core/EditorBlockContent';
import { hasAdjacentBlockLayout } from '../../editor/core/adjacentBlockLayout';
import { useRteWidgetRegistry } from '../../editor/core/context/RteHostContext';
import { useRteEditContext } from '../../editor/core/context/RteWidgetContext';
import type { RichTextNode } from '../../editor/types';
import {
  joinTextContainer,
  singleParagraphChild,
  splitTextContainer,
} from './textContainer';

export function TextContainerWidget() {
  const edit = useRteEditContext<{ sourceNode: RichTextNode }>();
  const registry = useRteWidgetRegistry();
  const node = edit.data.sourceNode;
  const [publication, setPublication] = useState<{
    node: RichTextNode;
    segments: RichTextNode[];
  } | null>(null);
  const segments =
    publication?.node === node
      ? publication.segments
      : splitTextContainer(node, registry);
  const child = singleParagraphChild(node);
  return (
    <EditorBlockContent
      id={`${edit.runtime.blockId}/content`}
      nodes={segments}
      inheritContentWidth={Boolean(
        child && hasAdjacentBlockLayout(child, registry),
      )}
      defaultTextStyle={edit.environment.values.defaultTextStyle}
      onChange={(nodes, options) =>
        edit.updateData(current => {
          const sourceNode = joinTextContainer(nodes, current.sourceNode);
          // The wrapper can add paragraph metadata when split again. Echo the
          // committed segments directly for our own document publication.
          setPublication({ node: sourceNode, segments: nodes });
          return { sourceNode };
        }, options)
      }
    />
  );
}
