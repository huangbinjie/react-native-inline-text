/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Paste dispatch respects the external text definition's parser and fallback.
 */
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorBlock } from 'react-native-block-editor/editor/edit/types';

import { useEditorPaste } from '@rte-test/hooks/useEditorPaste';
import { act, renderHook } from '@testing-library/react-native';

import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";

const customBlock: EditorBlock = {
  id: 'custom',
  widgetKey: 'external-note',
  data: { message: 'owned by external parser' },
};

function registryWithParser(parseHtml: jest.Mock, fallbackText: jest.Mock) {
  const base = createEditorWidgetRegistry().getByKey('text')!;
  const registry = new WidgetRegistry();
  registry.register({
    ...base,
    textBlocks: { ...base.textBlocks!, paste: { parseHtml, fallbackText } },
  });
  return registry;
}

it('inserts the external parser result without interpreting its custom node kind', () => {
  const parseHtml = jest.fn(() => ({
    blocks: [customBlock],
    hasMedia: false,
    isInlineOnly: false,
  }));
  const fallbackText = jest.fn();
  const insertBlocks = jest.fn();
  const { result } = renderHook(() =>
    useEditorPaste(
      {
        widgetRegistry: registryWithParser(parseHtml, fallbackText),
        getActiveEditingBlockId: () => 'input',
        insertBlocks,
      },
      DEFAULT_EDITOR_TEXT_STYLE,
    ),
  );
  act(() =>
    result.current.handlePasteHtml('input', {
      html: '<custom>payload</custom>',
      selection: { start: 0, end: 0 },
    }),
  );
  expect(parseHtml).toHaveBeenCalledWith(
    '<custom>payload</custom>',
    DEFAULT_EDITOR_TEXT_STYLE,
  );
  expect(insertBlocks).toHaveBeenCalledWith([customBlock]);
  expect(fallbackText).not.toHaveBeenCalled();
});

it('delegates a failed HTML parse to the same external node set fallback', () => {
  const parseHtml = jest.fn(() => {
    throw new Error('external parser failure');
  });
  const fallbackText = jest.fn(() => customBlock);
  const insertBlocks = jest.fn();
  const registry = registryWithParser(parseHtml, fallbackText);
  const { result } = renderHook(() =>
    useEditorPaste(
      {
        widgetRegistry: registry,
        getActiveEditingBlockId: () => 'input',
        insertBlocks,
      },
      DEFAULT_EDITOR_TEXT_STYLE,
    ),
  );
  act(() =>
    result.current.handlePasteHtml('input', {
      html: '<legacy>payload</legacy>',
      selection: { start: 0, end: 0 },
    }),
  );
  expect(fallbackText).toHaveBeenCalledWith(
    '<legacy>payload</legacy>',
    DEFAULT_EDITOR_TEXT_STYLE,
  );
  expect(insertBlocks).toHaveBeenCalledWith([customBlock]);
});

it('preserves styles deliberately returned by a custom text parser', () => {
  const style = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#ff0000' };
  const block = createTextBlock('custom color', style);
  const parseHtml = jest.fn(() => ({
    blocks: [block],
    hasMedia: false,
    isInlineOnly: true,
  }));
  const insertBlocks = jest.fn();
  const registry = registryWithParser(parseHtml, jest.fn());
  const { result } = renderHook(() =>
    useEditorPaste(
      {
        widgetRegistry: registry,
        getActiveEditingBlockId: () => 'input',
        insertBlocks,
      },
      DEFAULT_EDITOR_TEXT_STYLE,
    ),
  );
  act(() =>
    result.current.handlePasteHtml('input', {
      html: '<p>custom color</p>',
      selection: { start: 0, end: 0 },
    }),
  );
  expect(insertBlocks).toHaveBeenCalledWith([block]);
  expect(block.data.runs[0].style.color).toBe('#ff0000');
});

it('retains the default node set policy for pasted source-site colors', () => {
  const registry = createEditorWidgetRegistry();
  const insertBlocks = jest.fn();
  const { result } = renderHook(() =>
    useEditorPaste(
      {
        widgetRegistry: registry,
        getActiveEditingBlockId: () => 'input',
        insertBlocks,
      },
      DEFAULT_EDITOR_TEXT_STYLE,
    ),
  );
  act(() =>
    result.current.handlePasteHtml('input', {
      html: '<p><span style="color: #ffffff;">visible</span></p>',
      selection: { start: 0, end: 0 },
    }),
  );
  const block = insertBlocks.mock.calls[0][0][0] as EditorTextBlock;
  expect(block.data.text).toBe('visible');
  expect(block.data.runs[0].style.color).toBeUndefined();
});
