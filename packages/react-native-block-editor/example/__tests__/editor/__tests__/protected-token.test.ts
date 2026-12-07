import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';
/**
 * @author binmax
 * @date 2026-09-20
 * @description Regression coverage for atomic waitlist email variables.
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  applyStyleToTextRuns,
  deleteAtomicTokenFromRuns,
} from 'react-native-block-editor/editor/core/text/text-runs';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';

import { createEditorBlocksFromBodyJson as decodeBodyJson } from '@rte-test/serialization/deserialization';

import {
  buildEnrichedHtmlFromTextBlock,
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';

import { createEditorWidgetRegistry } from '../../../jest/rteRegistry';

const BODY_JSON = JSON.stringify({
  root: {
    children: [
      {
        children: [
          { text: 'Hi ', type: 'text' },
          {
            type: 'waitlist-email-variable',
            variableName: 'first_name',
            format: 1,
          },
          { text: ',', type: 'text' },
        ],
        type: 'katana-paragraph',
      },
    ],
    type: 'root',
  },
});

// These fixtures contain only text nodes; the decoder deliberately returns generic blocks.
const createEditorBlocksFromBodyJson = (
  ...args: Parameters<typeof decodeBodyJson>
) => decodeBodyJson(...args) as EditorTextBlock[];

describe('protected email variable runs', () => {
  it('deletes the complete variable on Backspace at its right boundary', () => {
    const runs = [
      { text: 'Hi ', style: DEFAULT_EDITOR_TEXT_STYLE },
      {
        text: '[First name]',
        protectedToken: 'first_name',
        style: DEFAULT_EDITOR_TEXT_STYLE,
      },
      { text: ',', style: DEFAULT_EDITOR_TEXT_STYLE },
    ];

    expect(
      deleteAtomicTokenFromRuns(runs, { start: 15, end: 15 }),
    ).toMatchObject({
      text: 'Hi ,',
      selection: { start: 3, end: 3 },
    });
    expect(deleteAtomicTokenFromRuns(runs, { start: 3, end: 3 })).toBeNull();
  });

  it('expands a selected range across the whole variable', () => {
    const runs = [
      { text: 'A', style: DEFAULT_EDITOR_TEXT_STYLE },
      {
        text: '[Shop name]',
        protectedToken: 'shop_name',
        style: DEFAULT_EDITOR_TEXT_STYLE,
      },
      { text: 'B', style: DEFAULT_EDITOR_TEXT_STYLE },
    ];

    expect(deleteAtomicTokenFromRuns(runs, { start: 0, end: 4 })).toMatchObject(
      {
        text: 'B',
        selection: { start: 0, end: 0 },
      },
    );
  });

  it('writes the default font metrics explicitly for the native editor', () => {
    const [block] = createEditorBlocksFromBodyJson(
      BODY_JSON,
      null,
      createEditorWidgetRegistry(),
    );
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    expect(buildNativeEnrichedHtmlFromTextBlock(block.data)).toContain(
      '<p style="font-size: 14px; line-height: 22.4px">',
    );
  });

  it('renders both brackets inside the variable bold range', () => {
    const [block] = createEditorBlocksFromBodyJson(
      BODY_JSON,
      null,
      createEditorWidgetRegistry(),
    );
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toContain(
      '<b><span data-variable="first_name">[First name]</span></b>\u200B',
    );
  });

  it('keeps adjacent text outside the protected token with a ZWSP boundary', () => {
    const [block] = createEditorBlocksFromBodyJson(
      BODY_JSON,
      null,
      createEditorWidgetRegistry(),
    );
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toMatch(
      /<\/span><\/b>\u200B(?:<span[^>]*>)?,/,
    );
  });

  it('keeps adjacent punctuation outside the protected run', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<html><p>Hi <b><span data-variable="first_name">[First name]</span></b>,</p></html>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.runs).toHaveLength(3);
    expect(parsed.runs[1]).toMatchObject({
      protectedToken: 'first_name',
      style: { bold: true },
      text: '[First name]',
    });
    expect(parsed.runs[2]).toMatchObject({ text: ',' });
    expect(parsed.runs[2]?.protectedToken).toBeFalsy();
  });

  it('uses one span for token identity and color', () => {
    const [block] = createEditorBlocksFromBodyJson(
      BODY_JSON,
      null,
      createEditorWidgetRegistry(),
    );
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    const coloredRuns = applyStyleToTextRuns(
      block.data.runs,
      { end: 8, start: 4 },
      style => ({ ...style, color: '#FF0000' }),
    );
    const html = buildEnrichedHtmlFromTextBlock({
      ...block.data,
      runs: coloredRuns,
    });

    expect(html).toContain(
      '<span data-variable="first_name" style="color: #FF0000">',
    );
    expect(html).not.toContain(
      '<span style="color: #FF0000"><span data-variable',
    );
    expect(coloredRuns.find(run => run.protectedToken)?.style.color).toBe(
      '#FF0000',
    );
    expect(coloredRuns.at(-1)).toMatchObject({ text: ',' });
    expect(coloredRuns.at(-1)?.style.color).not.toBe('#FF0000');
  });

  it('preserves token identity and style through body JSON serialization', () => {
    const blocks = createEditorBlocksFromBodyJson(
      BODY_JSON,
      null,
      createEditorWidgetRegistry(),
    );
    const block = blocks[0];
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    block.data.runs = applyStyleToTextRuns(
      block.data.runs,
      { end: 8, start: 4 },
      style => ({ ...style, color: '#00AA55' }),
    );

    const saved = JSON.parse(
      buildBodyJsonFromEditorBlocks(blocks, createEditorWidgetRegistry()),
    );
    const tokenNode = saved.root.children[0].children[1];
    expect(tokenNode.children).toBeUndefined();

    expect(tokenNode).toMatchObject({
      type: 'variable',
      variableName: 'first_name',
    });
    expect(tokenNode.style).toContain('font-weight: 700');
    expect(tokenNode.style).toContain('color: #00AA55');
    expect(saved.root.children[0].children[2]).toMatchObject({ text: ',' });
  });

  it('keeps an unformatted variable unbold after an editor round trip', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'katana-paragraph',
            children: [
              { type: 'waitlist-email-variable', variableName: 'first_name' },
            ],
          },
        ],
        type: 'root',
      },
    });
    const blocks = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    const block = blocks[0];
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    expect(block.data.runs[0]?.style.bold).toBe(false);
    const nativeHtml = buildEnrichedHtmlFromTextBlock(block.data);
    expect(nativeHtml).toContain('<span data-variable="first_name"');
    expect(nativeHtml).not.toContain('<b><span data-variable="first_name"');
    expect(
      parseEnrichedHtmlToTextBlock(nativeHtml, block.data.style).runs[0]?.style
        .bold,
    ).toBe(false);
    const saved = JSON.parse(
      buildBodyJsonFromEditorBlocks(blocks, createEditorWidgetRegistry()),
    );
    expect(saved.root.children[0].children[0].format).toBe(0);
  });

  it('shows the shop variable label while preserving its key and bold format', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'katana-paragraph',
            children: [
              {
                type: 'waitlist-email-variable',
                variableName: 'shop_name',
                format: 1,
              },
            ],
          },
        ],
        type: 'root',
      },
    });
    const blocks = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    const block = blocks[0];
    expect(block?.widgetKey).toBe('text');
    if (!block || block.widgetKey !== 'text') return;

    expect(block.data.runs[0]).toMatchObject({
      protectedToken: 'shop_name',
      style: { bold: true },
      text: '[Shop name]',
    });
    const saved = JSON.parse(
      buildBodyJsonFromEditorBlocks(blocks, createEditorWidgetRegistry()),
    );
    expect(saved.root.children[0].children[0]).toMatchObject({
      format: 1,
      type: 'variable',
      variableName: 'shop_name',
    });
  });
});
