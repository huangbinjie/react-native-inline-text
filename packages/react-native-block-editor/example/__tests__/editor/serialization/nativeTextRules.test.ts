/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Generic native text dispatch preserves owner-defined data without interpreting it.
 */
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from 'react-native-block-editor/editor/serialization/html-runs';

import { createTextBlock } from '@rte-test/edit/utils/builder';

it('delegates native projection and feedback to the text owner', () => {
  const registry = new WidgetRegistry();
  const data = { ...createTextBlock('Notice').data, emphasis: 'notice' };
  const toHtml = jest.fn(() => '<html><p><b>Notice</b></p></html>');
  const parseHtml = jest.fn(() => ({
    ...data,
    sourceNode: { type: 'notice-text', emphasis: 'notice' },
  }));
  registry.register({
    key: 'text',
    wireType: 'notice-text',
    decode: () => data,
    encode: () => ({ type: 'notice-text' }),
    textBlocks: {
      decode: () => [],
      encode: () => [],
      canRender: () => true,
      wrap: children => ({ type: 'notice-text', children }),
      unwrap: nodes => nodes,
      native: { toHtml, parseHtml, inputStyle: value => value.style },
    },
  });
  expect(buildNativeEnrichedHtmlFromTextBlock(data, registry)).toBe(
    '<html><p><b>Notice</b></p></html>',
  );
  const parsed = parseEnrichedHtmlToTextBlock(
    'native feedback',
    data.style,
    data.runs,
    registry,
  );
  expect(parsed).toEqual({
    ...data,
    sourceNode: { type: 'notice-text', emphasis: 'notice' },
  });
  expect(toHtml).toHaveBeenCalledWith(data);
  expect(parseHtml).toHaveBeenCalledWith(
    'native feedback',
    data.style,
    data.runs,
    undefined,
  );
});

it('edits and projects plain runs with no default node definitions', () => {
  const registry = new WidgetRegistry();
  const parsed = parseEnrichedHtmlToTextBlock(
    '<p>A<b>B</b></p>',
    DEFAULT_EDITOR_TEXT_STYLE,
    [],
    registry,
  );
  expect(parsed.text).toBe('AB');
  expect(parsed.runs.map(run => [run.text, run.style.bold])).toEqual([
    ['A', false],
    ['B', true],
  ]);
  for (const field of [
    'heading',
    'listType',
    'blockQuote',
    'listLevel',
    'listHost',
  ])
    expect(parsed).not.toHaveProperty(field);
  const html = buildNativeEnrichedHtmlFromTextBlock(
    { ...createTextBlock('AB').data, runs: parsed.runs },
    registry,
  );
  expect(html).toContain('<b>B</b>');
});
