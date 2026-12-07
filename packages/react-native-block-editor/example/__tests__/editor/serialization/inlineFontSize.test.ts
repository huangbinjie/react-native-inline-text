/**
 * iOS display-point run sizes must survive native HTML and saved JSON.
 * @author Bin Huang
 * @date 2026-10-10
 */
import React from 'react';
import { Platform } from 'react-native';
import { RichTextRenderer } from 'react-native-block-editor';
import { buildEditorBodyJson } from 'react-native-block-editor/editor/edit/utils';
import { buildNativeEnrichedHtmlFromTextBlock as buildCoreInputHtml } from 'react-native-block-editor/editor/serialization/html-runs';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";
import { mergeTextWidgetHtmlData } from "@package-test/components/molecules/editor-widgets/text/textNodeData";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";
import { render } from "../../../jest/rteRender";

const initialJson = JSON.stringify({
  root: {
    type: 'root',
    children: [
      {
        type: 'katana-paragraph',
        children: [
          { type: 'extended-text', text: 'small', style: 'font-size: 14px;' },
          {
            type: 'extended-text',
            text: 'large',
            style: 'font-size: 24px; color: #FF0000;',
          },
          { type: 'extended-text', text: 'end', style: 'font-size: 14px;' },
        ],
      },
    ],
  },
});

function textBlock(bodyJson = initialJson): EditorTextBlock {
  const block = createEditorBlocksFromBodyJson(
    bodyJson,
    null,
    createEditorWidgetRegistry(),
  )[0];
  if (block.widgetKey !== 'text') throw new Error('Expected a text block');
  return block as EditorTextBlock;
}

it('round-trips the same font sizes through JSON and native input', () => {
  let block = textBlock();
  for (let pass = 0; pass < 3; pass++) {
    const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
    expect(html).toContain('font-size: 24px');
    block.data = mergeTextWidgetHtmlData(block.data, html);
    expect(block.data.runs.map(run => run.style.fontSize)).toEqual([
      14, 24, 14,
    ]);
    const savedJson = buildEditorBodyJson(
      [block],
      createEditorWidgetRegistry(),
    );
    const saved = JSON.parse(savedJson);
    expect(
      saved.root.children[0].children.map(
        (node: { style: string }) =>
          node.style.match(/font-size:\s*(\d+)px/)?.[1],
      ),
    ).toEqual(['14', '24', '14']);
    block = textBlock(savedJson);
    expect(block.data.runs.map(run => run.style.fontSize)).toEqual([
      14, 24, 14,
    ]);
  }
});

it.each([' ', '\u00A0', '\t'])(
  'round-trips a standalone whitespace size run %j through HTML and saved JSON',
  whitespace => {
    let block = textBlock(
      JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'katana-paragraph',
              children: [
                { type: 'extended-text', text: 'A', style: 'font-size:14px;' },
                {
                  type: 'extended-text',
                  text: whitespace,
                  style: 'font-size:24px;',
                },
                { type: 'extended-text', text: 'B', style: 'font-size:14px;' },
              ],
            },
          ],
        },
      }),
    );
    for (let pass = 0; pass < 3; pass++) {
      block.data = mergeTextWidgetHtmlData(
        block.data,
        buildNativeEnrichedHtmlFromTextBlock(block.data),
      );
      expect(block.data.text).toBe(`A${whitespace}B`);
      expect(
        block.data.runs.map(run => [run.text, run.style.fontSize]),
      ).toEqual([
        ['A', 14],
        [whitespace, 24],
        ['B', 14],
      ]);
      block = textBlock(
        buildEditorBodyJson([block], createEditorWidgetRegistry()),
      );
      expect(block.data.text).toBe(`A${whitespace}B`);
      expect(block.data.runs.map(run => run.style.fontSize)).toEqual([
        14, 24, 14,
      ]);
    }
  },
);

it('keeps a whitespace size run at heading and BIUS boundaries', () => {
  const block = textBlock();
  const parsed = parseEnrichedHtmlToTextBlock(
    '<h2><span style="font-size:15px">A</span>' +
      '<b><i><u><s><span style="font-size:25px"> </span></s></u></i></b>' +
      '<span style="font-size:15px">B</span></h2>',
    block.data.style,
  );
  expect(parsed.heading).toBe('h2');
  expect(parsed.text).toBe('A B');
  expect(parsed.runs[1]).toMatchObject({
    text: ' ',
    style: {
      fontSize: 25,
      bold: true,
      italic: true,
      underline: true,
      strikethrough: true,
    },
  });
});

it('filters structural whitespace and formatted blank spans without adding paragraphs', () => {
  const block = textBlock();
  const html =
    '<ul>\n<li>\n<span style="font-size:15px">A</span>\n' +
    '<span style="font-size:25px">\r\n \t\r\n</span>\n</li> \t <li>\n' +
    '<span style="font-size:15px">B</span>\n</li>\n</ul>';
  const parsed = parseEnrichedHtmlToTextBlock(html, block.data.style);
  expect(parsed.text).toBe('A\nB');
  const data = mergeTextWidgetHtmlData(block.data, html);
  const saved = JSON.parse(
    buildEditorBodyJson([{ ...block, data }], createEditorWidgetRegistry()),
  );
  expect(saved.root.children).toHaveLength(2);
});

it('keeps the paragraph indent prefix outside the new font-size span', () => {
  let block = textBlock(
    JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'katana-paragraph',
            indent: 2,
            children: [
              {
                type: 'extended-text',
                text: 'A',
                format: 1,
                style: 'font-size:24px;',
              },
            ],
          },
        ],
      },
    }),
  );
  for (let pass = 0; pass < 3; pass++) {
    const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
    const parsed = parseEnrichedHtmlToTextBlock(html, block.data.style);
    expect(parsed.indent).toBe(2);
    block.data = mergeTextWidgetHtmlData(block.data, html);
    expect(block.data.text).toBe('A');
    expect(block.data.runs).toHaveLength(1);
    expect(block.data.runs[0].style.bold).toBe(true);
    const bodyJson = buildEditorBodyJson([block], createEditorWidgetRegistry());
    expect(JSON.parse(bodyJson).root.children[0].indent).toBe(2);
    block = textBlock(bodyJson);
  }
});

it.each([
  { tag: 'h1', expectedTag: 'h1' },
  { tag: 'h2', expectedTag: 'h2' },
  { tag: undefined, expectedTag: 'h2' },
])(
  'preserves mixed inline sizes in $expectedTag (source tag $tag)',
  ({ tag, expectedTag }) => {
    const block = textBlock(
      JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'extended-heading',
              tag,
              children: [
                { type: 'extended-text', text: 'A', style: 'font-size:14px;' },
                { type: 'extended-text', text: 'B', style: 'font-size:24px;' },
              ],
            },
          ],
        },
      }),
    );
    expect(block.data.heading).toBe(expectedTag);
    const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
    expect(html).toMatch(new RegExp(`<${expectedTag}(?:\\s|>)`));
    expect(html).toContain('font-size: 14px');
    expect(html).toContain('font-size: 24px');
    const bodyJson = buildEditorBodyJson([block], createEditorWidgetRegistry());
    const saved = JSON.parse(bodyJson);
    expect(
      saved.root.children[0].children.map(
        (node: { style: string }) =>
          node.style.match(/font-size:\s*(\d+)px/)?.[1],
      ),
    ).toEqual(['14', '24']);
  },
);

it('keeps size changes when native reports insertion, deletion and BIUS boundaries', () => {
  const block = textBlock();
  const html =
    '<html><p><span style="font-size:15px">small</span>' +
    '<b><i><span style="color:#FF0000; font-size:25px">largX</span></i></b>' +
    '<span style="font-size:15px">end</span></p></html>';
  const data = mergeTextWidgetHtmlData(block.data, html);
  expect(data.text).toBe('smalllargXend');
  expect(data.runs.map(run => run.style.fontSize)).toEqual([15, 25, 15]);
  expect(data.runs[1].style).toMatchObject({
    bold: true,
    italic: true,
    color: '#FF0000',
  });
  const parsed = parseEnrichedHtmlToTextBlock(
    buildNativeEnrichedHtmlFromTextBlock(data),
    data.style,
  );
  expect(parsed.runs).toEqual(data.runs);

  const savedJson = buildEditorBodyJson(
    [{ ...block, data }],
    createEditorWidgetRegistry(),
  );
  const restored = textBlock(savedJson);
  expect(restored.data.runs[1].style).toMatchObject({
    fontSize: 25,
    bold: true,
    italic: true,
  });
  const view = render(
    React.createElement(RichTextRenderer, { bodyJson: savedJson }),
  );
  expect(view.getByText('small')).toHaveStyle({ fontSize: 15 });
  expect(view.getByText('largX')).toHaveStyle({
    fontSize: 25,
    fontStyle: 'italic',
  });
  expect(view.getByText('end')).toHaveStyle({ fontSize: 15 });
});

it('inherits an outer size through color and link wrappers, restoring it on close', () => {
  const parsed = parseEnrichedHtmlToTextBlock(
    '<p><span style="font-size:25px">A<span style="color:#FF0000">B</span>' +
      '<span style="font-size:18.5px"><a href="https://example.com">C</a>D</span>E</span>F</p>',
    textBlock().data.style,
  );
  expect(parsed.runs.map(run => [run.text, run.style.fontSize])).toEqual([
    ['A', 25],
    ['B', 25],
    ['C', 18.5],
    ['D', 18.5],
    ['E', 25],
    ['F', 14],
  ]);
});

it.each(['0px', '-1px', 'Infinitypx', '24rem', '24pxgarbage'])(
  'rejects unsupported or invalid native size %s',
  size => {
    const parsed = parseEnrichedHtmlToTextBlock(
      `<p><span style="font-size:${size}">A</span></p>`,
      textBlock().data.style,
    );
    expect(parsed.runs[0].style.fontSize).toBe(14);
  },
);

it('preserves mixed inline font sizes on Android', () => {
  const original = Platform.OS;
  try {
    Platform.OS = 'android';
    const { data } = textBlock();
    for (const build of [
      buildCoreInputHtml,
      buildNativeEnrichedHtmlFromTextBlock,
    ]) {
      const html = build(data);
      const parsed = parseEnrichedHtmlToTextBlock(html, data.style);
      expect(parsed.runs.map(run => run.style.fontSize)).toEqual([14, 24, 14]);
    }
  } finally {
    Platform.OS = original;
  }
});
