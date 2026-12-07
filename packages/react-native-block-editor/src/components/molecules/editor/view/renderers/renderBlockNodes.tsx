/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Generic Registry block dispatch; concrete node viewers belong to the injected definitions.
 */
import React, { useMemo } from 'react';

import { RteWidgetProvider } from '../../core/context/RteWidgetContext';
import type { WidgetViewProps } from '../../core/registry/types';
import { BlockInstance } from '../../core/runtime/BlockInstance';
import { ViewBlockList } from '../../core/runtime/ViewBlockList';
import { wrapInlineTextNodes } from '../../core/text/inlineTextNodes';
import type { RichTextNode, RichTextRenderContext } from '../types';
import { renderInlineNode, renderInlineNodes } from './renderInlineNodes';

const warnedUnsupportedRichTextTypes = new Set<string>();
function warnUnsupportedRichTextType(type: string) {
  if (!type || warnedUnsupportedRichTextTypes.has(type)) return;
  warnedUnsupportedRichTextTypes.add(type);
  console.warn(
    `[RichTextRenderer] Unsupported node type "${type}" was skipped.`,
  );
}
export function renderRichTextBlockNode(
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  isLast: boolean,
  currentBlock?: WidgetViewProps['currentBlock'],
): React.ReactNode {
  const type = (node.type ?? '').toLowerCase();
  const definition = context.widgetRegistry.getViewByWireType(type, node);

  if (!definition) {
    warnUnsupportedRichTextType(type);
    return null;
  }

  if (definition.kind === 'hidden') {
    return null;
  }

  if (definition.kind === 'inline') {
    const [paragraph] = wrapInlineTextNodes([node], context.widgetRegistry);
    return paragraph === node
      ? renderInlineNode(node, key, context)
      : renderRichTextBlockNode(paragraph, key, context, isLast, currentBlock);
  }

  if (definition.kind === 'transparent') {
    return renderBlockNodes(node.children, key, context);
  }

  if (!definition.component) {
    warnUnsupportedRichTextType(type);
    return null;
  }

  if (!currentBlock) {
    return (
      <StandaloneViewBlock
        key={key}
        node={node}
        nodeKey={key}
        context={context}
        isLast={isLast}
        isDecorator={definition.isDecorator === true}
      />
    );
  }

  const Viewer = definition.component;
  const renderBlockChildren = (
    children = node.children,
    keySuffix = 'children',
    childContext = context,
  ) => renderBlockNodes(children, `${key}-${keySuffix}`, childContext);
  const renderInlineChildren = (
    children = node.children,
    keySuffix = 'children',
    childContext = context,
  ) => renderInlineNodes(children, `${key}-${keySuffix}`, childContext);

  return (
    <RteWidgetProvider
      key={key}
      value={{
        mode: 'view',
        view: context,
        depth: context.listDepth ?? 0,
        isLast,
        node,
        nodeKey: key,
        currentBlock,
        path: [key],
        renderBlockChildren,
        renderInlineChildren,
      }}
    >
      <Viewer
        context={context}
        isLast={isLast}
        node={node}
        nodeKey={key}
        currentBlock={currentBlock}
        renderBlockNodes={renderBlockNodes}
        renderInlineNodes={renderInlineNodes}
      />
    </RteWidgetProvider>
  );
}

function StandaloneViewBlock({
  node,
  nodeKey,
  context,
  isLast,
  isDecorator,
}: {
  node: RichTextNode;
  nodeKey: string;
  context: RichTextRenderContext;
  isLast: boolean;
  isDecorator: boolean;
}) {
  const block = useMemo(
    () =>
      new BlockInstance(
        nodeKey,
        node,
        current => current,
        () => isDecorator,
      ),
    [node, nodeKey, isDecorator],
  );
  return renderRichTextBlockNode(node, nodeKey, context, isLast, block);
}

export function renderBlockNodes(
  nodes: RichTextNode[] | undefined,
  keyPrefix: string,
  context: RichTextRenderContext,
  progressiveMount?: boolean,
): React.ReactNode[] {
  if (!nodes?.length) return [];
  return [
    <ViewBlockList
      key={keyPrefix}
      nodes={nodes}
      registry={context.widgetRegistry}
      contentWidth={context.contentWidth}
      progressiveMount={progressiveMount}
      renderBlock={(block, index) =>
        renderRichTextBlockNode(
          block.node,
          `${keyPrefix}-${index}`,
          context,
          !block.next,
          block,
        )
      }
    />,
  ];
}
