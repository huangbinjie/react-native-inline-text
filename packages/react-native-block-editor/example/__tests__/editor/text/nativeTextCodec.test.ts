/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Native feedback keeps the default node owner's existing source metadata.
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';
import { parseCssTextStyle } from 'react-native-block-editor/editor/utils/textStyles';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';
import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';
import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';

it('keeps Web text highlights through native editing and JSON save', () => {
  const registry = createEditorWidgetRegistry();
  const blocks = createEditorBlocksFromBodyJson(
    JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'extended-heading',
            tag: 'h2',
            children: [
              {
                type: 'extended-text',
                text: 'White',
                style: 'background-color: rgb(255, 255, 255)',
              },
              { type: 'extended-text', text: ' Plain' },
              {
                type: 'extended-text',
                text: ' Tint',
                style: 'background-color: #33669980',
              },
            ],
          },
        ],
      },
    }),
    null,
    registry,
  );
  const block = blocks[0] as EditorTextBlock;
  expect(block.widgetKey).toBe('text');
  const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
  expect(html).toContain('background-color: #ffffff');
  expect(html).toContain('background-color: #33669980');
  const edited = parseEnrichedHtmlToTextBlock(
    '<h2><span style="background-color:#ffffff">White!</span> Plain<span style="background-color:#33669980"><b> Tint</b></span></h2>',
    block.data.style,
    block.data.runs,
    block.data,
  );
  expect(edited.runs.map(run => run.style.color)).toEqual(
    Array(3).fill(block.data.style.color),
  );
  const saved = JSON.parse(
    buildBodyJsonFromEditorBlocks(
      [{ ...block, dirty: true, data: { ...block.data, ...edited } }],
      registry,
    ),
  );
  expect(
    saved.root.children[0].children.map(
      ({ text, style }: { text: string; style?: string }) => [
        text,
        parseCssTextStyle(style).backgroundColor,
      ],
    ),
  ).toEqual([
    ['White!', '#ffffff'],
    [' Plain', undefined],
    [' Tint', '#33669980'],
  ]);
  expect(
    parseCssTextStyle(saved.root.children[0].style).backgroundColor,
  ).toBeUndefined();
});

it.each(['br', 'linebreak', 'text'])(
  'bridges the Web %s break between highlighted lines',
  breakType => {
    const highlightedText = (text: string) => ({
      type: 'extended-text',
      text,
      style: 'background-color: #ffffff',
    });
    const children =
      breakType === 'text'
        ? [highlightedText('First\nSecond')]
        : [
            highlightedText('First'),
            { type: breakType, version: 1 },
            highlightedText('Second'),
          ];
    const [block] = createEditorBlocksFromBodyJson(
      JSON.stringify({
        root: {
          type: 'root',
          children: [{ type: 'katana-paragraph', format: 'center', children }],
        },
      }),
      null,
      createEditorWidgetRegistry(),
    ) as EditorTextBlock[];

    expect(block.data.text).toBe('First\nSecond');
    const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
    expect(html.match(/<br\/>/g)).toHaveLength(1);
    expect(html.split('<br/>')).toEqual([
      expect.stringMatching(/background-color: #ffffff[^>]*>First<\/span>/),
      expect.stringMatching(/background-color: #ffffff[^>]*>Second<\/span>/),
    ]);
  },
);

it('merges feedback indentation into the existing source node', () => {
  const sourceNode = {
    type: 'extended-heading',
    tag: 'h2',
    future: { keep: true },
  };
  const current = createTextBlock('Before', DEFAULT_EDITOR_TEXT_STYLE, {
    sourceNode,
    heading: 'h2',
  }).data;
  const parsed = parseEnrichedHtmlToTextBlock(
    '<h2>After</h2>',
    current.style,
    current.runs,
    current,
  );
  expect(parsed.sourceNode).toEqual({ ...sourceNode, indent: 0 });
  expect(sourceNode).not.toHaveProperty('indent');
});

it('does not fabricate node source metadata for unindented plain input', () => {
  expect(
    parseEnrichedHtmlToTextBlock('<p>Text</p>').sourceNode,
  ).toBeUndefined();
});
