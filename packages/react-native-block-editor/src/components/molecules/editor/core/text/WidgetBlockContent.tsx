/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Adapt public content representations to one nested block document.
 */
import { useMemoizedFn } from 'ahooks';
import { useState } from 'react';

import type { EditorTextBlock } from '../../edit/types';
import { createTextBlock } from '../../edit/utils/builder';
import {
  convertNodeToEditorBlocks,
  createEditorBlocksFromBodyJson,
} from '../../serialization/deserialization';
import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '../../serialization/html-runs';
import { buildBodyJsonFromEditorBlocks } from '../../serialization/serialize';
import type { RichTextNode } from '../../types';
import { EditorBlockContent } from '../EditorBlockContent';
import { useRteWidgetRegistry } from '../context/RteHostContext';
import type {
  WidgetInputContent,
  WidgetInputOptions,
  WidgetRuntimeContext,
} from '../registry/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from './constants';
import { isNativeInlineNode, wrapInlineTextNodes } from './inlineTextNodes';
import { getEditorNativeTextStyle } from './text-styles';

function contentNodes(
  content: WidgetInputContent,
  registry: ReturnType<typeof useRteWidgetRegistry>,
): RichTextNode[] {
  if (content.kind === 'nodes')
    return wrapInlineTextNodes(content.nodes, registry);
  const style =
    content.kind === 'runs' || content.kind === 'html'
      ? (content.style ?? DEFAULT_EDITOR_TEXT_STYLE)
      : DEFAULT_EDITOR_TEXT_STYLE;
  const blocks = (() => {
    if (content.kind === 'bodyJson')
      return createEditorBlocksFromBodyJson(content.bodyJson, null, registry);
    if (content.kind === 'runs')
      return [
        createTextBlock(content.runs.map(run => run.text).join(''), style, {
          runs: content.runs,
        }),
      ];
    return [
      {
        id: 'content-input',
        widgetKey: 'text',
        data: {
          ...parseEnrichedHtmlToTextBlock(content.html, style, [], registry),
          style,
        },
      },
    ];
  })();
  return JSON.parse(buildBodyJsonFromEditorBlocks(blocks, registry)).root
    .children;
}

export function WidgetBlockContent({
  runtime,
  options,
}: {
  runtime: WidgetRuntimeContext;
  options: WidgetInputOptions;
}) {
  const registry = useRteWidgetRegistry();
  const signature = JSON.stringify(options.content);
  const [snapshot, setSnapshot] = useState(() => ({
    signature,
    nodes: contentNodes(options.content, registry),
    published: null as string | null,
  }));
  if (signature !== snapshot.signature)
    setSnapshot(
      signature === snapshot.published
        ? { ...snapshot, signature }
        : {
            signature,
            nodes: contentNodes(options.content, registry),
            published: null,
          },
    );
  const inline =
    options.content.kind === 'nodes' &&
    options.content.nodes.every(node => isNativeInlineNode(node, registry));
  const change = useMemoizedFn(
    (
      children: RichTextNode[],
      operation: import('../registry/types').WidgetChangeOptions,
    ) => {
      const bodyJson = JSON.stringify({ root: { type: 'root', children } });
      const nodes = inline
        ? registry.getByKey('text')!.textBlocks!.unwrap(children)
        : children;
      const blocks = children.flatMap(node =>
        convertNodeToEditorBlocks(node, registry),
      );
      const text = blocks.filter(
        (block): block is EditorTextBlock => block.widgetKey === 'text',
      );
      const runs = text.flatMap((block, index) => [
        ...(index ? [{ text: '\n', style: block.data.style }] : []),
        ...block.data.runs,
      ]);
      let html: string | undefined;
      const getHtml = () =>
        (html ??=
          text.length === blocks.length && text.length === 1
            ? buildNativeEnrichedHtmlFromTextBlock(text[0].data, registry)
            : registry.serializeBodyJsonToHtml(bodyJson));
      const published = (() => {
        if (options.content.kind === 'nodes') return { kind: 'nodes', nodes };
        if (options.content.kind === 'bodyJson')
          return { kind: 'bodyJson', bodyJson };
        if (options.content.kind === 'runs')
          return { ...options.content, runs };
        return { ...options.content, html: getHtml() };
      })();
      setSnapshot(current => ({
        ...current,
        nodes: children,
        published: JSON.stringify(published),
      }));
      options.onChange(
        {
          nodes,
          bodyJson,
          runs,
          get html() {
            return getHtml();
          },
        },
        { ...operation, coalesce: operation.coalesce ?? 'none' },
      );
    },
  );
  return (
    <EditorBlockContent
      id={`${runtime.blockId}/content/${options.instanceId ?? 'content'}`}
      nodes={snapshot.nodes}
      editingTextBackgroundColor={options.editingTextBackgroundColor}
      defaultTextStyle={
        (options.content.kind === 'runs' || options.content.kind === 'html') &&
        options.content.style
          ? getEditorNativeTextStyle(options.content.style)
          : undefined
      }
      onChange={change}
    />
  );
}
