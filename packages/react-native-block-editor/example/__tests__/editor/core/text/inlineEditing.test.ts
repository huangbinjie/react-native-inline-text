/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Opaque inline identity across native HTML, formatting, removal and serialization.
 */
import type { RteWidgetDefinitions } from 'react-native-block-editor';
import { registerTextWidgets } from 'react-native-block-editor/editor/core/registerTextWidgets';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { linkPayloadFromNativePress } from 'react-native-block-editor/editor/core/text/inlineTextNodes';
import {
  applyLinkToTextRuns,
  applyStyleToTextRuns,
  normalizeTextRuns,
  reconcileTextChangeWithPlainText,
  removeLinkFromTextRuns,
  splitRunsAroundRange,
} from 'react-native-block-editor/editor/core/text/text-runs';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';
import type { RichTextNode } from 'react-native-block-editor/editor/types';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';
import { registerBuiltInViewers } from '@rte-test/view/registerBuiltInViewers';

import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../../jest/rteRegistry";
import { plainLinkWidgetDefinition } from "@package-test/components/molecules/editor-widgets/text/LinkWidget";
import { linkCodec } from "@package-test/components/molecules/editor-widgets/text/linkCodec";
import { textNodeDefinitions } from "@package-test/components/molecules/editor-widgets/text/textDefinitions";

const registry = createEditorWidgetRegistry();
registry.register(createRteWidgetDefinition({
  key: 'custom-annotation',
  wireType: 'custom-annotation',
  kind: 'inline',
  decode: (node, context) => ({
    sourceNode: node,
    runs: (node.children ?? []).flatMap(child =>
      context.decode(child, node, context.link, [
        ...(context.containers ?? []),
        { key: String(node.id), sourceNode: node },
      ]),
    ),
  }),
  encode: data => data.sourceNode,
  component: () => null,
}));
const textDefinitions: RteWidgetDefinitions = [
  ...textNodeDefinitions,
  {
    ...plainLinkWidgetDefinition,
    matches: (node, registry) =>
      node.customLink !== true &&
      !!plainLinkWidgetDefinition.matches?.(node, registry),
  },
];
const text = (text: string): RichTextNode => ({ type: 'extended-text', text });
const link = (fields: Partial<RichTextNode>): RichTextNode => ({
  type: 'link',
  url: '',
  children: [text('Same label')],
  ...fields,
});
const body = (children: RichTextNode[]) =>
  JSON.stringify({
    root: { type: 'root', children: [{ type: 'katana-paragraph', children }] },
  });
const decode = (children: RichTextNode[]) =>
  createEditorBlocksFromBodyJson(
    body(children),
    null,
    registry,
  )[0] as EditorTextBlock;
const save = (block: EditorTextBlock) =>
  JSON.parse(buildBodyJsonFromEditorBlocks([block], registry)).root.children[0];

it.each([true, false])(
  'routes text and structured links independently of registration order (external first: %s)',
  externalFirst => {
    const registry = new WidgetRegistry();
    const external = createRteWidgetDefinition({
      key: 'external-link',
      ...linkCodec,
      wireType: 'link',
      matches: node => node.customLink === true,
      kind: node =>
        node.children?.some(child => child.type === 'external-block')
          ? 'block'
          : 'inline',
      component: () => null,
    });
    if (externalFirst) registry.register(external);
    textDefinitions.forEach(definition => registry.register(definition));
    registerTextWidgets(registry);
    registerBuiltInViewers(registry);
    if (!externalFirst) registry.register(external);
    const normal = link({ url: 'https://example.com' });
    const inline = link({ customLink: true });
    const block = link({
      customLink: true,
      children: [
        {
          type: 'external-block',
        },
      ],
    });
    expect(registry.getByWireType('link', normal)?.key).toBe('plain-link');
    expect(registry.getByWireType('link', inline)?.key).toBe('external-link');
    expect(registry.getViewByWireType('link', normal)?.kind).toBe('inline');
    expect(registry.getViewByWireType('link', inline)?.kind).toBe('inline');
    expect(registry.getViewByWireType('link', block)?.kind).toBe('block');
    const decoded = createEditorBlocksFromBodyJson(
      JSON.stringify({ root: { type: 'root', children: [inline, block] } }),
      null,
      registry,
    );
    expect(decoded.map(block => block.widgetKey)).toEqual([
      'text',
      'external-link',
    ]);
  },
);

it('keeps equal labels and empty URLs distinct and restores all fields from native link IDs', () => {
  const a = link({
    id: 'wire-a',
    customId: 'target-a',
    future: { keep: true },
  });
  const b = link({
    id: 'wire-b',
    customMode: 'open-details',
    customEntityId: 'entity-b',
    customVariantId: 'v-b',
  });
  const block = decode([a, text(' between '), b]);
  const linked = block.data.runs.filter(run => run.link);
  expect(linked).toHaveLength(2);
  expect(linked[0].link!.key).not.toBe(linked[1].link!.key);
  const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
  expect(html.match(/data-rte-link-id=/g)).toHaveLength(2);
  const parsed = parseEnrichedHtmlToTextBlock(
    html.replace('Same label', 'Edited label'),
    block.data.style,
    block.data.runs,
  );
  block.data = { ...block.data, ...parsed };
  block.dirty = true;
  const saved = save(block).children;
  expect(saved[0]).toMatchObject({
    id: 'wire-a',
    customId: 'target-a',
    url: '',
    future: { keep: true },
    children: [{ text: 'Edited label' }],
  });
  expect(saved[2]).toMatchObject({
    id: 'wire-b',
    customMode: 'open-details',
    customEntityId: 'entity-b',
    customVariantId: 'v-b',
    url: '',
  });
  expect(JSON.stringify(saved)).not.toContain('data-rte');
});

it('groups formatted runs under one original link and preserves nested widget wrappers', () => {
  const source = link({
    id: 'link-a',
    customId: 'destination',
    children: [
      {
        type: 'custom-annotation',
        id: 'inner-annotation',
        hash: 'inner-hash',
        children: [text('First')],
      },
      text('Second'),
    ],
  });
  const block = decode([source]);
  block.data.runs = applyStyleToTextRuns(
    block.data.runs,
    { start: 1, end: 4 },
    style => ({ ...style, bold: true }),
  );
  const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
  const parsed = parseEnrichedHtmlToTextBlock(
    html,
    block.data.style,
    block.data.runs,
  );
  block.data = { ...block.data, ...parsed };
  block.dirty = true;
  const saved = save(block);
  expect(saved.children).toHaveLength(1);
  expect(saved.children[0]).toMatchObject({
    id: 'link-a',
    customId: 'destination',
  });
  expect(saved.children[0].children[0]).toMatchObject({
    type: 'custom-annotation',
    id: 'inner-annotation',
    hash: 'inner-hash',
  });
  expect(
    saved.children[0].children[0].children
      .map((node: RichTextNode) => node.text)
      .join(''),
  ).toBe('First');
  expect(saved.children[0].children[1].text).toBe('Second');
});

it('removes a link without removing its nested annotation metadata', () => {
  const block = decode([
    link({
      customId: 'link-a',
      children: [
        { type: 'custom-annotation', id: 'annotation-a', children: [text('Content')] },
      ],
    }),
  ]);
  block.data.runs = removeLinkFromTextRuns(block.data.runs, {
    start: 0,
    end: 7,
  });
  block.dirty = true;
  const saved = save(block);
  expect(saved.children[0]).toMatchObject({ type: 'custom-annotation', id: 'annotation-a' });
  expect(JSON.stringify(saved)).not.toContain('customId');
});

it('preserves custom fields when deleting part of a link and typing in its middle', () => {
  const block = decode([
    link({ action: 'open', targetId: 'target', children: [text('abcdef')] }),
  ]);
  const { before, after } = splitRunsAroundRange(block.data.runs, {
    start: 2,
    end: 4,
  });
  block.data.runs = normalizeTextRuns([...before, ...after]);
  block.data.text = 'abef';
  block.dirty = true;
  expect(save(block).children[0]).toMatchObject({
    action: 'open',
    targetId: 'target',
    children: [{ text: 'abef' }],
  });
  const html = buildNativeEnrichedHtmlFromTextBlock(block.data).replace(
    'abef',
    'abXef',
  );
  const parsed = parseEnrichedHtmlToTextBlock(
    html,
    block.data.style,
    block.data.runs,
  );
  const reconciled = reconcileTextChangeWithPlainText({
    fallbackStyle: block.data.style,
    previousRuns: block.data.runs,
    previousText: block.data.text,
    previousSelection: { start: 2, end: 2 },
    nextText: parsed.text,
    nextRuns: parsed.runs,
  });
  block.data = { ...block.data, ...parsed, runs: reconciled.runs };
  expect(save(block).children[0]).toMatchObject({
    action: 'open',
    targetId: 'target',
    children: [{ text: 'abXef' }],
  });
});

it('exports plain inline leaves as text inside their paragraph', () => {
  const html = registry.serializeBodyJsonToHtml(
    body([
      { type: 'emoji', text: '🙂' },
      { type: 'hashtag', text: '#topic' },
    ]),
  );
  expect(html).toContain('🙂#topic');
  expect(html.match(/<p\b/g)).toHaveLength(1);
});

it('dispatches newly created run links without inventing a wire node', () => {
  expect(
    linkPayloadFromNativePress(
      [
        {
          text: 'New link',
          style: DEFAULT_EDITOR_TEXT_STYLE,
          link: {
            key: 'new-link',
            text: 'New link',
            url: 'https://example.com/new',
          },
        },
      ],
      'new-link',
      'https://example.com/new',
    ),
  ).toEqual({ node: undefined, url: 'https://example.com/new' });
});

it('keeps an explicitly unlinked autolink unlinked after editing and saving', () => {
  const block = decode([
    {
      type: 'autolink',
      isUnlinked: true,
      url: 'https://example.com',
      children: [text('Unlinked')],
    },
  ]);
  block.dirty = true;
  block.data.text = 'Edited';
  block.data.runs = block.data.runs.map(run => ({ ...run, text: 'Edited' }));
  const node = save(block).children[0];
  expect(node).toMatchObject({
    type: 'autolink',
    isUnlinked: true,
    url: 'https://example.com',
  });
  const reopened = decode([node]);
  expect(reopened.data.runs.map(run => run.text).join('')).toBe('Edited');
  expect(reopened.data.runs.every(run => !run.link)).toBe(true);
  const html = registry.serializeBodyJsonToHtml(body([node]));
  expect(html).toContain('Edited');
  expect(html).not.toContain('<a');
});

it.each(['extended-quote', 'list'])(
  'retains nested paragraph text style through the %s codec',
  kind => {
    const paragraph = {
      type: 'katana-paragraph',
      style: 'font-family: Inter; color: #ff0000;',
      textFormat: 1,
      children: [text('Styled')],
    };
    const node =
      kind === 'list'
        ? {
            type: 'list',
            listType: 'bullet',
            children: [{ type: 'extended-listitem', children: [paragraph] }],
          }
        : { type: kind, children: [paragraph] };
    const blocks = createEditorBlocksFromBodyJson(
      JSON.stringify({ root: { type: 'root', children: [node] } }),
      null,
      registry,
    ) as EditorTextBlock[];
    expect(blocks[0].data.runs[0].style).toMatchObject({
      fontFamily: 'Inter',
      color: '#ff0000',
      bold: true,
    });
  },
);

it.each([false, true])(
  'preserves a newly applied link after save/reopen (already linked: %s)',
  alreadyLinked => {
    const source = alreadyLinked
      ? link({ url: 'https://example.com/old', children: [text('Click')] })
      : text('Click');
    const block = decode([source]);
    block.dirty = true;
    block.data.runs = applyLinkToTextRuns(
      block.data.runs,
      { start: 0, end: 5 },
      { text: 'Click', url: 'https://example.com/new' },
    );
    const node = save(block).children[0];
    expect(node).toMatchObject({
      type: 'link',
      url: 'https://example.com/new',
      children: [{ text: 'Click' }],
    });
    const reopened = decode([node]);
    expect(reopened.data.runs[0].link?.url).toBe('https://example.com/new');
  },
);

it('encodes a tab projection as a canonical text leaf without nested children', () => {
  const block = decode([{ type: 'tab' }, text('After')]);
  block.dirty = true;
  const node = save(block).children[0];
  expect(node).toMatchObject({ type: 'extended-text', text: '\t' });
  expect(node.children).toBeUndefined();
});

it('keeps a new link outside an external scalar inline codec', () => {
  registry.register(
    createRteWidgetDefinition({
      key: 'inline-scalar',
      wireType: 'inline-scalar',
      kind: 'inline',
      decode: node => ({
        sourceNode: node,
        runs: [{ text: String(node.label), style: DEFAULT_EDITOR_TEXT_STYLE }],
      }),
      encode: data => ({
        type: 'inline-scalar',
        label: data.runs.map(run => run.text).join(''),
        future: data.sourceNode.future,
      }),
    }),
  );
  const block = decode([
    { type: 'inline-scalar', label: 'Click', future: 'keep' },
  ]);
  block.dirty = true;
  block.data.runs = applyLinkToTextRuns(
    block.data.runs,
    { start: 0, end: 5 },
    { text: 'Click', url: 'https://example.com/new' },
  );
  const node = save(block).children[0];
  expect(node).toMatchObject({
    type: 'link',
    url: 'https://example.com/new',
    children: [{ type: 'inline-scalar', label: 'Click', future: 'keep' }],
  });
  expect(decode([node]).data.runs[0].link?.url).toBe('https://example.com/new');
});

it('keeps a custom inline link under its own codec instead of converting it to the default Link', () => {
  registry.register(
    createRteWidgetDefinition({
      key: 'inline-link-owner',
      wireType: 'inline-link-owner',
      kind: 'inline',
      decode: node => ({
        sourceNode: node,
        runs: [
          {
            text: String(node.caption),
            style: DEFAULT_EDITOR_TEXT_STYLE,
            link: {
              key: 'custom-link',
              text: String(node.caption),
              url: String(node.target),
              sourceNode: node,
            },
            inlineContainers: [{ key: 'custom-link', sourceNode: node }],
          },
        ],
      }),
      encode: data => ({
        type: 'inline-link-owner',
        caption: data.runs.map(run => run.text).join(''),
        target: data.runs[0].link?.url,
        future: data.sourceNode.future,
      }),
    }),
  );
  const block = decode([
    {
      type: 'inline-link-owner',
      caption: 'Custom',
      target: 'https://example.com/old',
      future: 'keep',
    },
  ]);
  block.dirty = true;
  block.data.runs = block.data.runs.map(run => ({
    ...run,
    link: { ...run.link!, url: 'https://example.com/new' },
  }));
  const node = save(block).children[0];
  expect(node).toEqual({
    type: 'inline-link-owner',
    caption: 'Custom',
    target: 'https://example.com/new',
    future: 'keep',
  });
  const reopened = decode([node]);
  expect(reopened.data.runs[0].link?.sourceNode?.type).toBe(
    'inline-link-owner',
  );
  expect(reopened.data.runs[0].link?.url).toBe('https://example.com/new');
});
