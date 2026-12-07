/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Generic inline dispatch with a default projection for node-owned runs codecs.
 */
import React from 'react';

import { RteWidgetProvider } from '../../core/context/RteWidgetContext';
import { NativeInlineText } from '../../core/text/NativeInlineText';
import type {
  RenderInlineNodes,
  RichTextNode,
  RichTextRenderContext,
} from '../types';

const warnedUnsupportedInlineTypes = new Set<string>();

function warnUnsupportedInlineType(type: string) {
  if (!type || warnedUnsupportedInlineTypes.has(type)) {
    return;
  }

  warnedUnsupportedInlineTypes.add(type);
  console.warn(`[RichTextRenderer] Unsupported inline node type "${type}".`);
}

export function renderInlineNode(
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  projectedChildren?: RenderInlineNodes,
): React.ReactNode {
  const type = (node.type ?? '').toLowerCase();
  const definition = context.widgetRegistry.getViewByWireType(type, node);
  const renderChildren = projectedChildren ?? renderInlineNodes;

  if (!definition) {
    warnUnsupportedInlineType(type);
    return null;
  }

  if (definition.kind === 'hidden') {
    return null;
  }

  if (definition.kind === 'transparent') {
    return (
      <React.Fragment key={key}>
        {renderChildren(node.children, key, context)}
      </React.Fragment>
    );
  }

  if (definition.kind !== 'inline') {
    warnUnsupportedInlineType(type);
    return null;
  }

  const Viewer = definition.component;
  const renderInlineChildren = (
    children = node.children,
    keySuffix = 'children',
    childContext = context,
  ) => renderChildren(children, `${key}-${keySuffix}`, childContext);

  return (
    <RteWidgetProvider
      key={key}
      value={{
        mode: 'view',
        view: context,
        depth: context.listDepth ?? 0,
        isLast: true,
        node,
        nodeKey: key,
        path: [key],
        renderInlineChildren,
      }}
    >
      {Viewer ? (
        <Viewer
          context={context}
          isLast
          node={node}
          nodeKey={key}
          renderInlineNodes={renderChildren}
        />
      ) : (
        <NativeInlineText
          context={context}
          isLast
          node={node}
          nodeKey={key}
          renderNode={renderInlineNode}
        />
      )}
    </RteWidgetProvider>
  );
}

export const renderInlineNodes: RenderInlineNodes = (
  nodes,
  keyPrefix,
  context,
) => {
  return (nodes ?? [])
    .map((node, index) =>
      renderInlineNode(node, `${keyPrefix}-${index}`, context),
    )
    .filter(node => node !== null);
};
