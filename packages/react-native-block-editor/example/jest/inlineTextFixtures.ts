import { toDocumentChange } from '@rte-test/core/text/inlineTextInputCodec';
import { buildNativeEnrichedHtmlFromTextBlock } from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextRun } from 'react-native-block-editor/editor/core/text/types';
import { buildInlineTextInputHtml } from 'react-native-block-editor/editor/serialization/html-runs';
import { parseCssDeclarations } from 'react-native-block-editor/editor/utils/textStyles';

import {
  parseInlineTextInputHtml,
  readInlineTextInputEnvelope,
} from '@rte-test/serialization/htmlRunParsing';


const INLINE_STYLE_DEFAULTS = {
  ...DEFAULT_EDITOR_TEXT_STYLE,
  fontSize: undefined,
  lineHeight: undefined,
};

export type InlineInputDocument = ReturnType<typeof readInputDocument>;

export function readInputDocument(
  html: string,
  sourceRuns: readonly EditorTextRun[] = [],
  knownRuns = sourceRuns,
) {
  const { tag, style } = readInlineTextInputEnvelope(html);
  const parsedRuns = parseInlineTextInputHtml(
    html,
    INLINE_STYLE_DEFAULTS,
    knownRuns,
  );
  const text = parsedRuns.map(run => run.text).join('');
  const indentLength = text.match(/^\u00A0+/)?.[0].length ?? 0;
  let runs = parsedRuns;
  if (text.slice(indentLength) === sourceRuns.map(run => run.text).join('')) {
    // Legacy HTML omits wrapper paths on variables and line breaks.
    let sourceIndex = 0;
    let sourceOffset = 0;
    let offset = -indentLength;
    runs = parsedRuns.map(run => {
      const start = offset;
      offset += run.text.length;
      while (
        sourceIndex + 1 < sourceRuns.length &&
        sourceOffset + sourceRuns[sourceIndex].text.length <= start
      ) {
        sourceOffset += sourceRuns[sourceIndex].text.length;
        sourceIndex++;
      }
      const source = sourceRuns[sourceIndex];
      if (
        !run.inlineContainers?.length &&
        source?.inlineContainers?.length &&
        (run.protectedToken ?? null) === (source.protectedToken ?? null) &&
        start >= sourceOffset &&
        offset <= sourceOffset + source.text.length
      )
        return { ...run, inlineContainers: source.inlineContainers };
      return run;
    });
  }
  const emptyStyle =
    !text && html.includes('\u200B')
      ? parseInlineTextInputHtml(
          html.replaceAll('\u200B', '\uFFFC'),
          INLINE_STYLE_DEFAULTS,
          knownRuns,
        )[0]?.style
      : undefined;
  return {
    runs,
    text,
    tag,
    style: parseCssDeclarations(style),
    indentLength,
    emptyStyle,
  };
}

export function writeInputHtml(document: InlineInputDocument) {
  const attributes = Object.entries(document.style)
    .map(([name, value]) => name + ': ' + value)
    .join('; ');
  return buildInlineTextInputHtml(
    document.runs,
    document.tag,
    attributes ? ' style="' + attributes + '"' : '',
  );
}

type InputProps = React.ComponentProps<
  typeof import('@rte-test/core/text/InlineTextInput').InlineTextInput
>;

export function fixtureHtml(
  document: InputProps['initialDocument'],
  tag?: string,
) {
  const heading = /^h[1-6]$/.test(tag ?? '') ? (tag as 'h1') : null;
  return buildNativeEnrichedHtmlFromTextBlock({
    ...document,
    runs: [...document.runs],
    heading,
  });
}

export function emitFixtureHtml(props: Omit<InputProps, 'ref'>, html: string) {
  const document = readInputDocument(
    html,
    props.sourceRuns ?? props.initialDocument.runs,
  );
  const end = document.text.length;
  props.onDocumentChange?.({
    ...toDocumentChange(document, { start: end, end }, props.baseTextStyle),
  });
}
