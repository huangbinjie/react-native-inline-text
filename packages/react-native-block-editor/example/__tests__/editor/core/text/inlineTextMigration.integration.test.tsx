/**
 * @author 黄斌杰
 * @date 2026-12-03
 * @description Exercise the production inline-text adapter across editing, saving and reading.
 */
import { createRef } from 'react';
import {
  RichTextEditor,
  type RichTextEditorHandle,
  RichTextRenderer,
  RteDefinitionsProvider,
  defaultEditorWidgetDefinitions,
} from 'react-native-block-editor';
import { FORMAT_FLAGS } from 'react-native-block-editor/editor/constants';

import { HEADING_TEXT_STYLE_MAP } from "@package-test/components/molecules/editor-widgets/text/headingConstants";

import {
  act,
  fireEvent,
  renderWithPortal,
} from "../../../../jest/rteRender";

import { externalInlineFixture } from '@test-harness/externalWidgetFixtures';
const render = (ui: React.ReactElement) => renderWithPortal(
  <RteDefinitionsProvider definitions={[...defaultEditorWidgetDefinitions, externalInlineFixture]}>{ui}</RteDefinitionsProvider>,
);

jest.unmock('@rte-test/core/text/InlineTextInput');
jest.mock(
  'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer',
  () => ({
    EditorInsertBlockDrawer: () => null,
  }),
);
jest.mock('@package-test/components/molecules/editor-widgets/text/EditorTextToolbar', () => ({
  EditorTextToolbar: () => null,
}));
jest.mock('@rte-test/core/text/drawers/EditorColorDrawer', () => ({
  EditorColorDrawer: () => null,
}));
jest.mock(
  'react-native-block-editor/editor/core/text/drawers/EditorLinkDrawer',
  () => ({
    EditorLinkDrawer: () => null,
  }),
);
const mockTypographyDrawer = jest.fn();
jest.mock('@package-test/components/molecules/editor-widgets/text/EditorTypographyDrawer', () => ({
  EditorTypographyDrawer: (props: object) => {
    mockTypographyDrawer(props);
    return null;
  },
}));

it('projects bodyJson text and inline typography directly into the input', () => {
  const text = '\u00A0A\u200BB';
  const editor = render(
    <RichTextEditor
      autoFocusEmpty={false}
      initialBodyJson={JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'katana-paragraph',
              children: [
                { type: 'extended-text', text },
                {
                  type: 'extended-text',
                  text: 'Styled',
                  style:
                    'font-family: Courier; font-weight: 600; letter-spacing: 2px;',
                },
              ],
            },
          ],
        },
      })}
    />,
  );
  expect(
    editor.getByTestId(/^enriched-input-/).props.initialContent,
  ).toMatchObject({
    text: text + 'Styled',
    styles: [
      expect.any(Object),
      {
        range: { start: text.length, end: text.length + 'Styled'.length },
        style: { fontFamily: 'Courier', fontWeight: '600', letterSpacing: 2 },
      },
    ],
  });
});

it('uses and saves the Title typing defaults in an empty native buffer', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const editor = render(
    <RichTextEditor ref={ref} initialPlainText="" autoFocusEmpty={false} />,
  );
  const input = () => editor.getByTestId(/^enriched-input-/);
  fireEvent(input(), 'focus');
  act(() => mockTypographyDrawer.mock.lastCall![0].onSelectPreset('title'));
  fireEvent(input(), 'contentReplace', {
    content: { text: '', styles: [] },
    selection: { start: 0, end: 0 },
  });
  expect(input().props.initialContent).toMatchObject({ text: '', styles: [] });
  expect(input().props.defaultStyle).toMatchObject({
    fontSize: HEADING_TEXT_STYLE_MAP.h1.fontSize,
    lineHeight: HEADING_TEXT_STYLE_MAP.h1.lineHeight,
    bold: true,
  });
  fireEvent(input(), 'change', {
    edit: {
      kind: 'replace',
      range: { start: 0, end: 0 },
      inserted: { text: 'Title', styles: [] },
    },
    selection: { start: 5, end: 5 },
  });
  const [title] = JSON.parse(await ref.current!.prepareSave()).root.children;
  expect(title.tag).toBe('h1');
  expect(title.children[0]).toMatchObject({
    text: 'Title',
    format: FORMAT_FLAGS.bold,
  });
});

it('replays an exact native edit without losing a neighboring Bookmark on save and reopen', async () => {
  const bookmark = {
    type: 'fixture-inline',
    id: 'bookmark-1',
    futureBookmarkField: { keep: true },
    children: [{ type: 'extended-text', text: 'target' }],
  };
  const bodyJson = JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          type: 'katana-paragraph',
          id: 'paragraph-1',
          children: [{ type: 'extended-text', text: 'A🙂' }, bookmark],
        },
      ],
    },
  });
  const ref = createRef<RichTextEditorHandle>();
  const editor = render(
    <RichTextEditor
      ref={ref}
      initialBodyJson={bodyJson}
      autoFocusEmpty={false}
    />,
  );
  const input = editor.getByTestId(/^enriched-input-/);
  expect(input.props.initialContent.text).toBe('A🙂target');
  await act(async () => {
    fireEvent(input, 'focus');
    fireEvent(input, 'change', {
      edit: {
        kind: 'replace',
        range: { start: 1, end: 3 },
        inserted: { text: 'Z', styles: [] },
      },
      selection: { start: 2, end: 2 },
    });
  });
  const saved = await ref.current!.prepareSave();
  const children = JSON.parse(saved).root.children[0].children as Array<{
    text?: string;
  }>;
  expect(
    children
      .slice(0, -1)
      .map(node => node.text)
      .join(''),
  ).toBe('AZ');
  expect(children.at(-1)).toEqual(
    expect.objectContaining({
      ...bookmark,
      children: [expect.objectContaining(bookmark.children[0])],
    }),
  );
  editor.unmount();
  const preview = render(<RichTextRenderer bodyJson={saved} />);
  expect(preview.getByTestId('mock-inline-rich-text').props.content.text).toBe(
    'AZtarget',
  );
});

it('routes Return at a UTF-16 caret into the existing block split and undo', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const editor = render(
    <RichTextEditor ref={ref} initialPlainText="A🙂B" autoFocusEmpty={false} />,
  );
  const input = editor.getByTestId(/^enriched-input-/);
  fireEvent(input, 'focus');
  const original = await ref.current!.prepareSave();
  fireEvent(input, 'keyboardAction', {
    key: 'Enter',
    shiftKey: false,
    selection: { start: 3, end: 3 },
  });
  const saved = JSON.parse(await ref.current!.prepareSave());
  expect(
    saved.root.children.map((block: { children: { text: string }[] }) =>
      block.children.map(node => node.text).join(''),
    ),
  ).toEqual(['A🙂', 'B']);
  act(() => expect(ref.current!.undo()).toBe(true));
  expect(await ref.current!.prepareSave()).toBe(original);
});

it.each(['', 'Plain '])(
  'keeps Title typography when clearing underline on a link with prefix %j',
  async prefix => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const link = {
        type: 'link',
        url: 'https://example.com/fff',
        children: [
          {
            type: 'extended-text',
            text: 'Fff',
            format: FORMAT_FLAGS.underline,
          },
        ],
      };
      const ref = createRef<RichTextEditorHandle>();
      const editor = render(
        <RichTextEditor
          ref={ref}
          initialBodyJson={JSON.stringify({
            root: {
              type: 'root',
              children: [
                {
                  type: 'katana-paragraph',
                  id: 'paragraph-1',
                  children: [
                    ...(prefix
                      ? [
                          {
                            type: 'extended-text',
                            text: prefix,
                            format: FORMAT_FLAGS.underline,
                          },
                        ]
                      : []),
                    link,
                  ],
                },
              ],
            },
          })}
          autoFocusEmpty={false}
        />,
      );
      const input = () => editor.getByTestId(/^enriched-input-/);
      const acknowledgeReplacement = () => {
        const text = prefix + 'Fff';
        fireEvent(input(), 'contentReplace', {
          content: { text, styles: [] },
          selection: { start: text.length, end: text.length },
        });
      };
      const drawer = () => mockTypographyDrawer.mock.lastCall![0];
      const { fontSize, lineHeight } = HEADING_TEXT_STYLE_MAP.h1;

      fireEvent(input(), 'focus');
      act(() => drawer().onSelectPreset('title'));
      acknowledgeReplacement();
      expect(input().props.defaultStyle).toMatchObject({
        fontSize,
        lineHeight,
      });

      // User clicks U after the heading command's feedback window has passed.
      now.mockReturnValue(11_000);
      act(() => drawer().onToggleUnderline());
      acknowledgeReplacement();

      expect(input().props.defaultStyle).toMatchObject({
        fontSize,
        lineHeight,
      });
      const saved = await ref.current!.prepareSave();
      const [title] = JSON.parse(saved).root.children;
      expect(title.tag).toBe('h1');
      const savedLink = title.children.at(-1);
      expect(savedLink.url).toBe(link.url);
      expect(savedLink.children[0].text).toBe('Fff');
      expect(savedLink.children[0].format & FORMAT_FLAGS.underline).toBe(0);

      editor.unmount();
      const reopened = render(
        <RichTextEditor initialBodyJson={saved} autoFocusEmpty={false} />,
      );
      expect(
        reopened.getByTestId(/^enriched-input-/).props.defaultStyle,
      ).toMatchObject({
        fontSize,
        lineHeight,
      });
    } finally {
      now.mockRestore();
    }
  },
);
