/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Bind read-only widgets to sibling runtimes and lay out adjacent widgets.
 */
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { useViewportIntersection } from "../../../viewport/VisibilityViewport";

import type { RichTextNode } from '../../types';
import {
  adjacentBlockListStyle,
  getAdjacentViewBlockStyles,
} from '../adjacentBlockLayout';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import { type BlockInstance, createViewBlockInstances } from './BlockInstance';

const BLOCK_BATCH_SIZE = 3;

type RenderBlock = (
  block: BlockInstance<RichTextNode>,
  index: number,
) => React.ReactNode;

interface ViewBlockProps {
  block: BlockInstance<RichTextNode>;
  index: number;
  renderBlock: RenderBlock;
}

const ViewBlock = memo<ViewBlockProps>(function ViewBlock(props) {
  const { block, index, renderBlock } = props;
  return renderBlock(block, index);
});

function ViewBlockListTail({
  onReach,
}: {
  onReach: (hasViewport: boolean) => void;
}) {
  const ref = useRef<ViewInstance>(null);
  const { hasViewport, isVisible, measure } = useViewportIntersection(ref);
  useEffect(() => {
    if (!hasViewport || isVisible) onReach(hasViewport);
  }, [hasViewport, isVisible, onReach]);

  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      onLayout={measure}
      style={styles.preloadArea}
    />
  );
}

export function ViewBlockList({
  nodes,
  registry,
  contentWidth,
  renderBlock,
  progressiveMount = false,
}: {
  nodes: readonly RichTextNode[];
  registry: WidgetRegistry;
  contentWidth: number;
  renderBlock: RenderBlock;
  progressiveMount?: boolean;
}) {
  const blocks = useMemo(
    () =>
      createViewBlockInstances(
        nodes,
        node =>
          registry.getViewByWireType((node.type ?? '').toLowerCase(), node)
            ?.isDecorator === true,
      ),
    [nodes, registry],
  );
  const [mountedCount, setMountedCount] = useState(BLOCK_BATCH_SIZE);
  const adjacentStyles = useMemo(
    () => getAdjacentViewBlockStyles(nodes, registry, contentWidth),
    [nodes, registry, contentWidth],
  );
  if (adjacentStyles.size) {
    const lastMounted = adjacentStyles.get(mountedCount - 1);
    // A progressive batch must mount both cells in a row together.
    const end = progressiveMount
      ? mountedCount +
        (lastMounted && lastMounted.marginRight === undefined ? 1 : 0)
      : blocks.length;
    return (
      <View style={adjacentBlockListStyle}>
        {blocks.slice(0, end).map((block, index) => (
          <View
            key={block.id}
            style={adjacentStyles.get(index) ?? styles.fullWidth}
          >
            <ViewBlock block={block} index={index} renderBlock={renderBlock} />
          </View>
        ))}
        {end < blocks.length && (
          <ViewBlockListTail
            key={end}
            onReach={hasViewport =>
              setMountedCount(
                hasViewport ? end + BLOCK_BATCH_SIZE : blocks.length,
              )
            }
          />
        )}
      </View>
    );
  }
  if (!progressiveMount) {
    return blocks.map((block, index) => (
      <React.Fragment key={index}>{renderBlock(block, index)}</React.Fragment>
    ));
  }

  return (
    <>
      {blocks.slice(0, mountedCount).map((block, index) => (
        <ViewBlock
          key={block.id}
          block={block}
          index={index}
          renderBlock={renderBlock}
        />
      ))}
      {mountedCount < blocks.length && (
        // Measure the new tail after each batch instead of reusing its old visibility.
        <ViewBlockListTail
          key={mountedCount}
          onReach={hasViewport =>
            setMountedCount(
              hasViewport ? mountedCount + BLOCK_BATCH_SIZE : blocks.length,
            )
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fullWidth: { width: '100%' },
  // Overlap the end of the document to prefetch without adding to its height.
  preloadArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 240,
  },
});
