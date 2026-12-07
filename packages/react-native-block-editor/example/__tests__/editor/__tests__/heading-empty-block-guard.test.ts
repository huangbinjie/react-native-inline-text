/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Production native HTML codec preserves empty heading presets and excludes primers from stored data.
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildRichTextNodesFromEditorBlock } from 'react-native-block-editor/editor/edit/utils';

import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";
import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";

it.each(['h1', 'h2', 'h4'] as const)(
  'retains empty %s typing attributes without changing stored text',
  heading => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
    block.data.heading = heading;
    const original = JSON.stringify(block);
    const html = buildNativeEnrichedHtmlFromTextBlock(block.data);
    const parsed = parseEnrichedHtmlToTextBlock(html, block.data.style);
    expect(parsed).toMatchObject({ heading, text: '', runs: [] });
    expect(html).toContain('\u200B');
    const firstCharacter = parseEnrichedHtmlToTextBlock(
      html.replace(/\u200B/g, 'A'),
      block.data.style,
    );
    expect(firstCharacter.heading).toBe(heading);
    expect(firstCharacter.runs[0].style.bold).toBe(true);
    expect(JSON.stringify(block)).toBe(original);
    const saved = buildRichTextNodesFromEditorBlock(
      { ...block, dirty: true },
      createEditorWidgetRegistry(),
    );
    expect(saved[0].tag).toBe(heading);
    expect(JSON.stringify(saved)).not.toContain('\u200B');
  },
);

it('leaves an empty body without a native heading primer', () => {
  const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
  expect(buildNativeEnrichedHtmlFromTextBlock(block.data)).toBe('');
});
