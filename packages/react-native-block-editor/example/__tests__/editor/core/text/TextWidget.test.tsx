import { getEnrichedInputBaseTextStyle } from 'react-native-block-editor/editor/core/text/EnrichedInput';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildEditorBodyJson } from 'react-native-block-editor/editor/edit/utils';
import { restoreEditorLineHeightFromBlockStyle } from 'react-native-block-editor/editor/serialization/html-runs';

import { createEditorBlocksFromBodyJson as decodeBodyJson } from '@rte-test/serialization/deserialization';

import {
  buildEnrichedHtmlFromTextBlock,
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { mergeTextWidgetHtmlData } from '@package-test/components/molecules/editor-widgets/text/textNodeData';
import type {
  EditorTextBlock,
  EditorTextBlockData,
} from '@package-test/components/molecules/editor-widgets/text/types';

import { createEditorWidgetRegistry } from '../../../../jest/rteRegistry';

// These fixtures contain only text nodes; the decoder deliberately returns generic blocks.
const createEditorBlocksFromBodyJson = (
  ...args: Parameters<typeof decodeBodyJson>
) => decodeBodyJson(...args) as EditorTextBlock[];

describe('mergeTextWidgetHtmlData', () => {
  it('keeps Web line-height in JSON while using App line-height for native input', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [
              {
                format: 0,
                style:
                  'font-size: 14px; line-height: 20px; font-weight: 400; font-style: normal',
                text: 'World is that',
                type: 'extended-text',
              },
            ],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });
    const [block] = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );

    expect(block.widgetKey).toBe('text');
    if (block.widgetKey !== 'text') return;

    expect(block.data.style.fontSize).toBe(14);
    expect(block.data.style.lineHeight).toBe(20);
    expect(buildEnrichedHtmlFromTextBlock(block.data)).not.toContain(
      'line-height: 22.4px',
    );
    expect(buildNativeEnrichedHtmlFromTextBlock(block.data)).toContain(
      'line-height: 22.4px',
    );

    const nativeParsed = parseEnrichedHtmlToTextBlock(
      buildNativeEnrichedHtmlFromTextBlock(block.data),
      block.data.style,
    );
    const restoredRuns = restoreEditorLineHeightFromBlockStyle(
      nativeParsed.runs,
      block.data.style,
    );
    expect(restoredRuns[0]?.style.lineHeight).toBe(20);

    const savedJson = buildEditorBodyJson(
      [block],
      createEditorWidgetRegistry(),
    );
    expect(savedJson).toContain('line-height: 20px');
    expect(savedJson).not.toContain('line-height: 22.4px');
    expect(
      getEnrichedInputBaseTextStyle({
        ...block.data.style,
        lineHeight: 20,
      }).lineHeight,
    ).toBe(22.4);
  });

  it('writes native formatting changes back into generic text data', () => {
    const currentData: EditorTextBlockData = {
      runs: [
        {
          link: null,
          style: { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true },
          text: 'Hello',
        },
      ],
      style: { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true },
      text: 'Hello',
    };

    const nextData = mergeTextWidgetHtmlData(
      currentData,
      '<html><p>Hello</p></html>',
    );

    expect(nextData.text).toBe('Hello');
    expect(nextData.runs[0]?.style.bold).toBe(false);
    expect(nextData.style.bold).toBe(true);
  });

  it('preserves and updates runtime indent metadata', () => {
    const currentData: EditorTextBlockData = {
      runs: [
        {
          link: null,
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: 'Hello',
        },
      ],
      sourceNode: { type: 'katana-paragraph', indent: 1 },
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: 'Hello',
    };

    const nextData = mergeTextWidgetHtmlData(
      currentData,
      '<html><p>\u00A0\u00A0Hello</p></html>',
    );

    expect(nextData.sourceNode?.indent).toBe(1);
  });

  it('preserves listLevel when native HTML reflows an edited list item', () => {
    const currentData: EditorTextBlockData = {
      listLevel: 3,
      listType: 'number',
      runs: [
        {
          link: null,
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: '',
        },
      ],
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: '',
    };

    const nextData = mergeTextWidgetHtmlData(
      currentData,
      '<html><p>typed</p></html>',
    );

    expect(nextData.listLevel).toBe(3);
    expect(nextData.sourceNode?.indent).toBe(3);
    expect(nextData.text).toBe('typed');
  });
});
