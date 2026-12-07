/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import type { WidgetInputContent } from 'react-native-block-editor/editor/core/registry/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { RichTextNode } from 'react-native-block-editor/editor/types';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { WidgetRuntimeContextImpl } from '@rte-test/core/runtime/WidgetRuntimeContext';
import { RteText } from '@rte-test/core/text/RteText';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';
import { fireEvent, render } from '@test-harness/rteRender';

const nodes: RichTextNode[] = [
  {
    type: 'katana-paragraph',
    children: [{ type: 'extended-text', text: 'Read only text' }],
  },
];
const contents: WidgetInputContent[] = [
  { kind: 'nodes', nodes },
  {
    kind: 'bodyJson',
    bodyJson: JSON.stringify({ root: { type: 'root', children: nodes } }),
  },
  {
    kind: 'runs',
    runs: [{ text: 'Read only text', style: DEFAULT_EDITOR_TEXT_STYLE }],
  },
  { kind: 'html', html: '<p>Read only text</p>' },
];

it.each(contents)(
  'renders $kind as native read-only text without creating an input region',
  content => {
    const createRegion = jest.spyOn(
      WidgetRuntimeContextImpl.prototype,
      'createRegion',
    );
    const original = JSON.stringify(content);
    try {
      const view = render(
        <RichTextContainer widgetRegistry={createEditorWidgetRegistry()}>
          <RteText mode="view" content={content} />
        </RichTextContainer>,
      );
      expect(view.getByText('Read only text')).toBeTruthy();
      expect(view.getByTestId('mock-inline-rich-text').props.content.text).toBe(
        'Read only text',
      );
      expect(view.queryByText('•')).toBeNull();
      expect(createRegion).not.toHaveBeenCalled();
      expect(JSON.stringify(content)).toBe(original);
    } finally {
      createRegion.mockRestore();
    }
  },
);

it('keeps the full source of a clicked view link and responds to navigation disabling', () => {
  const node: RichTextNode = {
    type: 'link',
    url: 'https://example.com/target',
    futureMetadata: { keep: true },
    children: [{ type: 'extended-text', text: 'Bookmark text' }],
  };
  const registry = createEditorWidgetRegistry();
  const onLinkPress = jest.fn();
  const content = (disabled: boolean) => (
    <RichTextContainer widgetRegistry={registry}>
      <RteText
        mode="view"
        content={{ kind: 'nodes', nodes: [node] }}
        onLinkPress={onLinkPress}
        disableLinkNavigation={disabled}
      />
    </RichTextContainer>
  );
  const view = render(content(false));
  fireEvent.press(view.getByText('Bookmark text'));
  expect(onLinkPress).toHaveBeenCalledWith({
    node,
    url: 'https://example.com/target',
  });
  onLinkPress.mockClear();
  view.rerender(content(true));
  const native = view.getByTestId('mock-inline-rich-text');
  expect(native.props.content.annotations).toEqual([]);
  fireEvent.press(view.getByText('Bookmark text'));
  expect(onLinkPress).not.toHaveBeenCalled();
});

it('keeps adjacent inline text and links in one paragraph in view mode', () => {
  const view = render(
    <RichTextContainer widgetRegistry={createEditorWidgetRegistry()}>
      <RteText
        mode="view"
        content={{
          kind: 'nodes',
          nodes: [
            { type: 'extended-text', text: 'Before ' },
            {
              type: 'link',
              url: 'https://example.com',
              children: [{ type: 'extended-text', text: 'Link' }],
            },
            { type: 'extended-text', text: ' After' },
          ],
        }}
      />
    </RichTextContainer>,
  );
  expect(view.getByText('Before Link After')).toBeTruthy();
});
