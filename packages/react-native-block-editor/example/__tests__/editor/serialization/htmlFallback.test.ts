/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { buildFallbackHtml } from 'react-native-block-editor/editor/serialization/htmlFallback';
import { parseRichTextContent } from 'react-native-block-editor/editor/serialization/parseRichTextContent';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';

const legacy = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [
        {
          type: 'text',
          text: '<legacy>',
          marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
        },
      ],
    },
  ],
};

it('uses plain text without guessing legacy node types when no rules are registered', () => {
  expect(buildFallbackHtml(legacy, '<plain>', new WidgetRegistry())).toBe(
    '<p>&lt;plain&gt;</p>',
  );
});

it('uses the external default node set for legacy headings and link marks', () => {
  const parsed = parseRichTextContent(
    JSON.stringify(legacy),
    null,
    null,
    createEditorWidgetRegistry(),
  );
  expect(parsed.kind).toBe('html');
  expect(parsed).toMatchObject({
    html: '<h2><a href="https://example.com">&lt;legacy&gt;</a></h2>',
  });
});

it('dispatches an external legacy adapter and preserves explicit HTML precedence', () => {
  const base = createEditorWidgetRegistry().getByKey('text')!;
  const convert = jest.fn(() => '<p>custom projection</p>');
  const registry = new WidgetRegistry();
  registry.register({
    ...base,
    textBlocks: { ...base.textBlocks!, fallbackHtml: convert },
  });
  expect(
    parseRichTextContent(JSON.stringify(legacy), 'plain', null, registry),
  ).toEqual({ kind: 'html', html: '<p>custom projection</p>' });
  expect(convert).toHaveBeenCalledWith(legacy, 'plain');
  convert.mockClear();
  expect(
    parseRichTextContent(
      JSON.stringify(legacy),
      'plain',
      '<p>provided</p>',
      registry,
    ),
  ).toEqual({ kind: 'html', html: '<p>provided</p>' });
  expect(convert).not.toHaveBeenCalled();
});
