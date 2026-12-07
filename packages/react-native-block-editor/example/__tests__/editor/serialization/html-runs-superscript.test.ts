/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description Superscript/subscript HTML and wire-format round trips.
 */
import { FORMAT_FLAGS } from 'react-native-block-editor/editor/constants';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  applyStyleToTextRuns,
  normalizeTextRuns,
} from 'react-native-block-editor/editor/core/text/text-runs';

import { applyHeadingStyleToRuns } from '@package-test/components/molecules/editor-widgets/text/headingStyle';
import { plainTextCodec } from '@package-test/components/molecules/editor-widgets/text/inlineNodeCodec';
import { buildInlineNodeFromRun } from '@package-test/components/molecules/editor-widgets/text/inlineNodeEncoding';
import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { clearTextNodeFormatting } from '@package-test/components/molecules/editor-widgets/text/textNodeFormatting';

const baseStyle = DEFAULT_EDITOR_TEXT_STYLE;

it('keeps adjacent subscript and superscript runs when changing heading presets', () => {
  const runs = applyHeadingStyleToRuns(
    [
      { text: 'Price', style: baseStyle },
      { text: '12', style: { ...baseStyle, subscript: true } },
      { text: '32', style: { ...baseStyle, superscript: true } },
    ],
    'h1',
  );
  const html = buildNativeEnrichedHtmlFromTextBlock({
    text: 'Price1232',
    style: baseStyle,
    heading: 'h2',
    runs: applyHeadingStyleToRuns(runs, 'h2'),
  });

  const parsed = parseEnrichedHtmlToTextBlock(html, baseStyle);
  expect(parsed.heading).toBe('h2');
  expect(
    parsed.runs.map(({ text, style }) => [
      text,
      Boolean(style.subscript),
      Boolean(style.superscript),
    ]),
  ).toEqual([
    ['Price', false, false],
    ['12', true, false],
    ['32', false, true],
  ]);
});

it.each(['subscript', 'superscript'] as const)(
  'round-trips %s in the Web bitmask without changing its base font size',
  script => {
    const node = {
      format: FORMAT_FLAGS[script],
      style: 'font-size: 24px',
      text: '12',
      type: 'extended-text',
    };
    const decoded = plainTextCodec.decode(node, {
      containers: [],
      decode: () => [],
      link: undefined,
      parentNode: { type: 'katana-paragraph' },
      style: baseStyle,
    });

    const run = decoded.runs[0];
    expect(run.style[script]).toBe(true);
    expect(run.style.fontSize).toBe(24);
    expect(buildInlineNodeFromRun(run)).toMatchObject({
      format: FORMAT_FLAGS[script],
      style: expect.stringContaining('font-size: 24px'),
    });
  },
);

it('clears the selected subscript and preserves the adjacent superscript', () => {
  const cleared = clearTextNodeFormatting(
    {
      runs: [
        { text: '12', style: { ...baseStyle, subscript: true } },
        { text: '32', style: { ...baseStyle, superscript: true } },
      ],
      style: baseStyle,
      text: '1232',
    },
    { start: 0, end: 2 },
  );
  expect(
    cleared.runs.map(({ text, style }) => [
      text,
      style.subscript,
      style.superscript,
    ]),
  ).toEqual([
    ['12', false, false],
    ['32', false, true],
  ]);
});

it('does not merge a superscript run into adjacent text after recoloring', () => {
  const runs = normalizeTextRuns([
    { text: 'Price', style: baseStyle },
    { text: '12', style: { ...baseStyle, superscript: true } },
    { text: '32', style: baseStyle },
  ]);

  const recolored = applyStyleToTextRuns(
    runs,
    { start: 7, end: 9 },
    current => ({ ...current, color: '#e91e63' }),
    true,
  );

  expect(
    recolored.map(run => [run.text, run.style.superscript, run.style.color]),
  ).toEqual([
    ['Price', false, undefined],
    ['12', true, undefined],
    ['32', false, '#e91e63'],
  ]);
});
