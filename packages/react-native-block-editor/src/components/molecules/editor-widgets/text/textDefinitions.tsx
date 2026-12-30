/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Default document nodes injected through the existing WidgetRegistry.
 */
import { TextCommandBridge } from './TextCommandBridge';
import { useCallback } from 'react';

import {
  TextWidget,
  type TextWidgetEditorProps,
  type TextWidgetInputOptions,
} from "./TextNodeEditor";
import type {
  EditorTextBlock,
  EditorTextBlockData,
} from "./types";

import { registerAdjacentBlockRule } from '../../editor/core/adjacentBlockLayout';
import { useRteEditContext } from '../../editor/core/context/RteWidgetContext';
import {
  useRteViewContext,
  useRteWidget,
} from '../../editor/core/context/RteWidgetContext';
import { textWidgetDefinition } from '../../editor/core/registerTextWidgets';
import { createRteWidgetDefinition } from '../../editor/core/registry/createRteWidgetDefinition';
import type {
  WidgetDefinition,
  WidgetViewProps,
} from '../../editor/core/registry/types';
import { hasNativeInlineChildren } from '../../editor/core/text/inlineTextNodes';
import { mergeInlineContextNode } from '../../editor/utils/textStyles';
import { renderRichTextBlockNode } from '../../editor/view/renderers/renderBlockNodes';
import { Paragraph } from './Paragraph';
import { TextBlockFrame } from './TextBlockFrame';
import { TextContainerWidget } from './TextContainerWidget';
import { TextNodeScope, useListMarkerLayout } from './TextNodeScope';
import {
  renderHeadingNode,
  renderListNode,
  renderQuoteNode,
} from './blockViewers';
import { isSemanticallyEmptyEditorBody } from './draftRules';
import { EDITOR_HEADING_HTML_STYLE } from './headingConstants';
import { hasHeadingTypographyOverride } from './headingSource';
import { indentTextNode } from './indentTextNode';
import {
  linebreakTextCodec,
  plainTextCodec,
  tabTextCodec,
  variableTextCodec,
} from './inlineNodeCodec';
import { ProtectedTokenInlineViewer, TextInlineViewer } from './inlineViewers';
import { buildFallbackHtml } from './legacyHtml';
import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from './nativeTextCodec';
import { fallbackPlainTextToBlock, parsePasteHtmlToBlocks } from './paste';
import { decodeTextBlocks } from './textBlockDecoding';
import { encodeTextBlocks } from './textBlockEncoding';
import { singleParagraphChild } from './textContainer';
import { getTextBlockInputTextStyle } from './textNodeData';
import { clearTextNodeFormatting, indentTextInput } from './textNodeFormatting';
import { inferTextStyleFromNode } from './textNodeStyles';
import { serializeTextWidgetToHtml } from './toHtml';

function ParagraphViewer(props: WidgetViewProps) {
  return <Paragraph {...props} renderBlockNode={renderRichTextBlockNode} />;
}
function HeadingViewer({ node, nodeKey, context, isLast }: WidgetViewProps) {
  return renderHeadingNode(node, nodeKey, context, isLast);
}
function QuoteViewer({ node, nodeKey, context, isLast }: WidgetViewProps) {
  return renderQuoteNode(node, nodeKey, context, isLast);
}
function ListViewer({ node, nodeKey, context, isLast }: WidgetViewProps) {
  return renderListNode(node, nodeKey, context, isLast);
}
function TextViewer() {
  const context = useRteViewContext();
  const { node, nodeKey, isLast, renderInlineChildren } = useRteWidget();
  // A surrounding inline codec may already have transformed this leaf's runs.
  const projected = renderInlineChildren?.();
  return projected?.length ? (
    <>{projected}</>
  ) : (
    <TextInlineViewer
      node={node}
      nodeKey={nodeKey}
      isLast={isLast}
      context={context}
    />
  );
}
function VariableViewer() {
  const { node, nodeKey, isLast } = useRteWidget();
  return (
    <ProtectedTokenInlineViewer
      node={node}
      nodeKey={nodeKey}
      isLast={isLast}
      context={useRteViewContext()}
    />
  );
}
function EditableTextNode() {
  const edit = useRteEditContext<EditorTextBlockData>();
  const env = edit.environment;
  const blockId = edit.runtime.blockId;
  const marker = useListMarkerLayout(blockId);
  const { data } = edit;
  const textStyle = env.values.defaultTextStyle;
  const listIndex = marker?.index ?? null;
  const listMarkerIndent = marker?.indent;
  const listMarkerWidth = marker?.width;
  const renderFrame = useCallback<
    NonNullable<TextWidgetEditorProps['renderFrame']>
  >(
    (children, sizeStyle, paragraphMinHeight) => (
      <TextBlockFrame
        block={{ id: blockId, widgetKey: 'text', data }}
        sizeStyle={sizeStyle}
        textStyle={textStyle}
        paragraphMinHeight={paragraphMinHeight}
        listIndex={listIndex}
        listMarkerIndent={listMarkerIndent}
        listMarkerWidth={listMarkerWidth}
      >
        {children}
      </TextBlockFrame>
    ),
    [blockId, data, textStyle, listIndex, listMarkerIndent, listMarkerWidth],
  );
  return (
    <TextWidget
      mode="edit"
      {...edit}
      input={
        {
          textBlockProps: {
            style: env.values.defaultTextStyle,
            singleLine: env.values.singleLine,
            onSubmitEditing: env.host.onSubmitEditing,
            placeholder: env.values.placeholder,
            placeholderTextColor: env.values.placeholderTextColor,
            editingTextBackgroundColor: env.values.editingTextBackgroundColor,
            isEditingText: env.isEditing,
            onIndent: env.host.onIndent,
            onPasteHtml: env.host.onPaste,
            onSelect: env.host.onSelect,
            onStopEditingText: env.host.onStopEditing,
            onTextSelectionChange: env.host.onChangeSelection,
            renderFrame,
          },
        } satisfies TextWidgetInputOptions
      }
    />
  );
}

const textBlockWireTypes: readonly string[] = [
  'katana-paragraph',
  'paragraph',
  'heading',
  'extended-heading',
  'quote',
  'extended-quote',
  'list',
  'listitem',
  'extended-listitem',
];

const textNodes: WidgetDefinition<
  EditorTextBlockData,
  import('../../editor/types').RichTextNode
> = {
  ...textWidgetDefinition,
  decode: (node, context) => {
    if (!context) return textWidgetDefinition.decode(node);
    const parent =
      node === context.parentNode
        ? node
        : mergeInlineContextNode(context.parentNode, node);
    const runs = (node.children ?? []).flatMap(child =>
      context.decode(child, parent),
    );
    return {
      sourceNode: node,
      runs,
      text: runs.map(run => run.text).join(''),
      style: inferTextStyleFromNode(node),
    };
  },
  key: 'text',
  component: EditableTextNode,
  toHtml: serializeTextWidgetToHtml,
  matches: node =>
    typeof node.type === 'string' && textBlockWireTypes.includes(node.type),
  wireType: 'katana-paragraph',
  wireTypes: textBlockWireTypes,
  textBlocks: {
    Commands: TextCommandBridge,
    indent: indentTextNode,
    Scope: TextNodeScope,
    native: {
      toHtml: buildNativeEnrichedHtmlFromTextBlock,
      parseHtml: parseEnrichedHtmlToTextBlock,
      inputStyle: data =>
        getTextBlockInputTextStyle(
          data.style,
          (data as EditorTextBlockData).heading,
          (data as EditorTextBlockData).listType != null,
          hasHeadingTypographyOverride(data as EditorTextBlockData),
        ),
      htmlStyle: EDITOR_HEADING_HTML_STYLE,
      clearFormatting: clearTextNodeFormatting,
      indent: indentTextInput,
    },
    fallbackHtml: buildFallbackHtml,
    paste: {
      parseHtml: (html, style) => {
        const parsed = parsePasteHtmlToBlocks(html, style);
        // The default editor uses a light background; source-site colors can hide pasted text.
        for (const block of parsed.blocks) {
          if (block.widgetKey !== 'text') continue;
          for (const run of (block as EditorTextBlock).data.runs)
            run.style.color = undefined;
        }
        return parsed;
      },
      fallbackText: fallbackPlainTextToBlock,
    },
    unwrap: nodes =>
      nodes.flatMap((node, index) => {
        if (
          ![
            'katana-paragraph',
            'paragraph',
            'heading',
            'extended-heading',
            'quote',
            'extended-quote',
          ].includes(node.type ?? '')
        )
          return [node];
        return [
          ...(index ? [{ type: 'linebreak', version: 1 }] : []),
          ...(node.children ?? []),
        ];
      }),
    isEmptyDraft: isSemanticallyEmptyEditorBody,
    isEmptyPlaceholder: block => {
      const data = block.data as EditorTextBlockData;
      return (
        data.blockQuote !== true &&
        data.heading == null &&
        data.listType == null &&
        data.text.trim().length === 0
      );
    },
    decode: decodeTextBlocks,
    encode: encodeTextBlocks,
    canRender: (node, registry) =>
      [
        'katana-paragraph',
        'paragraph',
        'heading',
        'extended-heading',
        'quote',
        'extended-quote',
      ].includes(node.type ?? '') && hasNativeInlineChildren(node, registry),
    wrap: children => ({ type: 'katana-paragraph', children }),
  },
  view: [
    {
      kind: 'block',
      wireTypes: ['katana-paragraph', 'paragraph'],
      component: ParagraphViewer,
    },
    {
      kind: 'block',
      wireTypes: ['heading', 'extended-heading'],
      component: HeadingViewer,
    },
    {
      kind: 'block',
      wireTypes: ['quote', 'extended-quote'],
      component: QuoteViewer,
    },
    { kind: 'block', wireType: 'list', component: ListViewer },
    { kind: 'transparent', wireTypes: ['listitem', 'extended-listitem'] },
  ],
};
const textContainer = createRteWidgetDefinition({
  key: 'text-container',
  wireType: 'internal-text-container',
  component: TextContainerWidget,
  selectionControls: () => ({ dragHandle: true }),
});

registerAdjacentBlockRule(textNodes, {
  unwrap: node =>
    node.type === 'katana-paragraph' || node.type === 'paragraph'
      ? singleParagraphChild(node)
      : undefined,
});
registerAdjacentBlockRule(textContainer, { unwrap: singleParagraphChild });

export const textNodeDefinitions = [
  textNodes,
  textContainer,
  createRteWidgetDefinition({
    key: 'inline-text',
    wireType: 'extended-text',
    wireTypes: ['extended-text', 'text'],
    kind: 'inline',
    toHtml: serializeTextWidgetToHtml,
    ...plainTextCodec,
    component: TextViewer,
  }),
  createRteWidgetDefinition({
    key: 'plain-inline-text',
    wireType: 'emoji',
    wireTypes: ['emoji', 'hashtag'],
    kind: 'inline',
    toHtml: serializeTextWidgetToHtml,
    ...plainTextCodec,
  }),
  createRteWidgetDefinition({
    key: 'linebreak',
    wireType: 'linebreak',
    wireTypes: ['br', 'break', 'line-break', 'linebreak'],
    kind: 'inline',
    toHtml: () => '<br />',
    ...linebreakTextCodec,
  }),
  createRteWidgetDefinition({
    key: 'tab',
    wireType: 'tab',
    kind: 'inline',
    ...tabTextCodec,
  }),
  createRteWidgetDefinition({
    key: 'variable',
    wireType: 'variable',
    wireTypes: ['variable', 'waitlist-email-variable'],
    kind: 'inline',
    ...variableTextCodec,
    component: VariableViewer,
  }),
] as const;
