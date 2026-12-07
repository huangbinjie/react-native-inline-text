/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import { createRef } from 'react';
import { DEFAULT_EDITOR_TEXT_STYLE as style } from 'react-native-block-editor/editor/core/text/constants';
import type {
  EditorTextInputHandle,
  InlineTextDocumentChange,
} from 'react-native-block-editor/editor/core/text/inlineTextInputTypes';
import type {
  TextHtmlPaste,
  TextSelectionState,
} from 'react-native-inline-text';

import { InlineTextInput } from '@rte-test/core/text/InlineTextInput';

import { act, fireEvent, render } from '@test-harness/rteRender';

jest.unmock('@rte-test/core/text/InlineTextInput');

const document = (text: string) => ({
  text,
  style,
  runs: text ? [{ text, style }] : [],
});

it('uses the acknowledged replacement for subsequent native edits and the save snapshot', async () => {
  const ref = createRef<EditorTextInputHandle>();
  const changes: Array<InlineTextDocumentChange | undefined> = [];
  const view = render(
    <InlineTextInput
      ref={ref}
      initialDocument={document('old')}
      onDocumentChange={change => changes.push(change)}
      style={{}}
      testID="input"
    />,
  );
  act(() => ref.current?.replaceDocument(document('new')));
  const input = view.getByTestId('input');

  fireEvent(input, 'change', {
    edit: {
      kind: 'replace',
      range: { start: 3, end: 3 },
      inserted: { text: '!', styles: [] },
    },
    selection: { start: 4, end: 4 },
  });
  fireEvent(input, 'contentReplace', {
    content: { text: 'new', styles: [] },
    selection: { start: 3, end: 3 },
  });
  fireEvent(input, 'change', {
    edit: {
      kind: 'replace',
      range: { start: 3, end: 3 },
      inserted: { text: '？\n', styles: [] },
    },
    selection: { start: 5, end: 5 },
  });

  expect(changes.map(change => change?.text)).toEqual(['new？\n']);
});

it('applies the registry typography preset for the input envelope tag', () => {
  const view = render(
    <InlineTextInput
      initialDocument={document('Quote')}
      tag="blockquote"
      htmlStyle={{ blockquote: { fontSize: 21 } }}
      style={{}}
      testID="input"
    />,
  );
  expect(view.getByTestId('input').props.defaultStyle.fontSize).toBe(21);
});

it('combines native selection styles with the editor paragraph context without editing text', () => {
  const onChangeState = jest.fn();
  const onDocumentChange = jest.fn();
  const onChangeSelection = jest.fn();
  const view = render(
    <InlineTextInput
      initialDocument={{
        ...document('Title'),
        style: { ...style, align: 'right' },
      }}
      onChangeState={onChangeState}
      tag="h3"
      onDocumentChange={onDocumentChange}
      onChangeSelection={onChangeSelection}
      style={{}}
      testID="input"
    />,
  );
  const unset = { kind: 'uniform', value: null } as const;
  const selection: TextSelectionState = {
    selection: { start: 0, end: 5 },
    styles: {
      bold: { kind: 'mixed' },
      italic: { kind: 'uniform', value: true },
      underline: unset,
      strikethrough: unset,
      color: unset,
      backgroundColor: unset,
      fontSize: unset,
      fontFamily: unset,
      fontWeight: unset,
      letterSpacing: unset,
      subscript: unset,
      superscript: unset,
    },
  };

  fireEvent(view.getByTestId('input'), 'selectionStateChange', selection);

  expect(onChangeSelection).toHaveBeenCalledWith(selection.selection);
  expect(onChangeState).toHaveBeenCalledWith(
    expect.objectContaining({
      tag: 'h3',
      alignment: 'right',
      bold: { isActive: false, isConflicting: true, isBlocking: false },
      italic: { isActive: true, isConflicting: false, isBlocking: false },
    }),
  );
  expect(onDocumentChange).not.toHaveBeenCalled();
});

it('passes the plugin paste payload and its selection to the editor', () => {
  const onPasteHtml = jest.fn();
  const onChangeSelection = jest.fn();
  const view = render(
    <InlineTextInput
      initialDocument={document('Draft')}
      onPasteHtml={onPasteHtml}
      onChangeSelection={onChangeSelection}
      style={{}}
      testID="input"
    />,
  );
  const paste: TextHtmlPaste = {
    html: '<b>Paste</b>',
    selection: { start: 1, end: 3 },
  };
  fireEvent(view.getByTestId('input'), 'pasteHtml', paste);
  expect(onChangeSelection).toHaveBeenCalledWith(paste.selection);
  expect(onPasteHtml).toHaveBeenCalledWith(paste);
});
