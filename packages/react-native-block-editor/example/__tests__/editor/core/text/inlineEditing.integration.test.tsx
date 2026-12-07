/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { createRef, useState } from 'react';
import { Button, View } from 'react-native';
import {
  RichTextEditor,
  type RichTextEditorHandle,
  RichTextRenderer,
  RteDefinitionsProvider,
} from 'react-native-block-editor';
import {
  useRteEditContext,
  useRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import type { WidgetInputContent } from 'react-native-block-editor/editor/core/registry/types';
import { BlockInstance } from 'react-native-block-editor/editor/core/runtime/BlockInstance';
import { EnrichedTextSurface } from 'react-native-block-editor/editor/core/runtime/EnrichedTextSurface';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { EditorInsertBlockDrawer } from 'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer';
import * as documentSerialization from 'react-native-block-editor/editor/serialization/serialize';
import type { RichTextNode } from 'react-native-block-editor/editor/types';
import { RteText, SortableBlockList } from 'react-native-block-editor/runtime';

import type { ReactTestInstance } from 'react-test-renderer';
import { projectInputContent } from '@rte-test/core/text/inlineTextInputCodec';
import { buildNativeEnrichedHtmlFromTextBlock } from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { readInputDocument } from '@test-harness/inlineTextFixtures';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';
import {
  act,
  fireEvent as nativeFireEvent,
  render,
  within,
} from '@testing-library/react-native';

import { HEADING_TEXT_STYLE_MAP } from '@package-test/components/molecules/editor-widgets/text/headingConstants';
import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';
import { withPortalHost } from '@test-harness/rteRender';
import { defaultEditorWidgetDefinitions as editorWidgetDefinitions } from 'react-native-block-editor';

jest.mock(
  'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer',
  () => ({
    EditorInsertBlockDrawer: () => null,
  }),
);
const mockInputCommit = jest.fn();
const mockInputMount = jest.fn();
const mockBlockListRender = jest.fn();
jest.mock('@rte-test/core/SortableBlockList', () => {
  const actual = jest.requireActual('@rte-test/core/SortableBlockList');
  return {
    ...actual,
    SortableBlockList: (props: { data: readonly unknown[] }) => {
      mockBlockListRender(props.data);
      return <actual.SortableBlockList {...props} />;
    },
  };
});
jest.mock('react-native-block-editor/editor/core/text/EnrichedInput', () => {
  const { Profiler } = require('react');
  const actual = jest.requireActual(
    'react-native-block-editor/editor/core/text/EnrichedInput',
  );
  return {
    ...actual,
    EditorEnrichedTextInput: (props: {
      blockId: string;
      autoFocus?: boolean;
    }) => (
      <Profiler
        id={props.blockId}
        onRender={(...args: Parameters<React.ProfilerOnRenderCallback>) => {
          mockInputCommit(...args);
          if (args[1] === 'mount')
            mockInputMount(props.blockId, props.autoFocus);
        }}
      >
        <actual.EditorEnrichedTextInput {...props} />
      </Profiler>
    ),
  };
});
jest.mock(
  '@package-test/components/molecules/editor-widgets/text/EditorTextToolbar',
  () => ({
    EditorTextToolbar: () => null,
  }),
);
jest.mock(
  'react-native-block-editor/editor/core/text/drawers/EditorLinkDrawer',
  () => ({ EditorLinkDrawer: () => null }),
);
jest.mock('@rte-test/core/text/drawers/EditorColorDrawer', () => ({
  EditorColorDrawer: () => null,
}));
jest.mock(
  '@package-test/components/molecules/editor-widgets/text/EditorTypographyDrawer',
  () => ({
    EditorTypographyDrawer: () => null,
  }),
);
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));
jest.mock('@package-test/hooks/useNotification', () => ({
  useNotification: () => ({ error: jest.fn() }),
}));
jest.mock('@package-test/components/atoms/ui/AppImage', () => ({
  AppImage: (props: object) => {
    const { View: NativeView } = jest.requireActual('react-native');
    return <NativeView testID="link-media" {...props} />;
  },
}));

// HTML is fixture notation; events below use the current native styled-text contract.
function editorInputProps(input: ReactTestInstance) {
  let current: ReactTestInstance | null = input;
  while (current && !current.props.initialDocument) current = current.parent;
  if (!current) throw new Error('Expected an InlineTextInput ancestor');
  return current.props as React.ComponentProps<
    typeof import('@rte-test/core/text/InlineTextInput').InlineTextInput
  >;
}
function inputHtml(input: ReactTestInstance) {
  const props = editorInputProps(input);
  return buildNativeEnrichedHtmlFromTextBlock({
    ...props.initialDocument,
    runs: [...props.initialDocument.runs],
    heading: /^h[1-6]$/.test(props.tag ?? '') ? (props.tag as 'h1') : null,
  });
}
const selections = new WeakMap<object, { start: number; end: number }>();
const fireEvent = Object.assign(
  (input: ReactTestInstance, event: string, value?: any) => {
    if (event === 'changeHtml') {
      const props = editorInputProps(input);
      const document = readInputDocument(
        value,
        props.sourceRuns ?? props.initialDocument.runs,
      );
      const selection = {
        start: document.text.length,
        end: document.text.length,
      };
      selections.set(input, selection);
      return nativeFireEvent(input, 'change', {
        edit: {
          kind: 'replace',
          range: { start: 0, end: props.initialDocument.text.length },
          inserted: projectInputContent(document, props.htmlStyle?.a),
        },
        selection,
      });
    }
    if (event === 'changeSelection') {
      selections.set(input, value);
      return nativeFireEvent(input, 'selectionStateChange', {
        selection: value,
        styles: Object.fromEntries(
          [
            'bold',
            'italic',
            'underline',
            'strikethrough',
            'subscript',
            'superscript',
          ].map(key => [key, { kind: 'uniform', value: null }]),
        ),
      });
    }
    if (event === 'keyboardAction') {
      const end = editorInputProps(input).initialDocument.text.length;
      return nativeFireEvent(input, event, {
        ...value,
        shiftKey: false,
        selection: selections.get(input) ?? { start: end, end },
      });
    }
    if (event === 'linkPress')
      return nativeFireEvent(input, event, {
        ...value,
        id: JSON.stringify([value.id, value.url]),
      });
    return nativeFireEvent(input, event, value);
  },
  nativeFireEvent,
);

const text = (text: string): RichTextNode => ({ type: 'extended-text', text });
const paragraph = (children: RichTextNode[]): RichTextNode => ({
  type: 'katana-paragraph',
  id: 'paragraph-1',
  futureParagraph: { keep: true },
  children,
});
const body = (nodes: RichTextNode[]) =>
  JSON.stringify({ root: { type: 'root', children: nodes } });
const imageLink: RichTextNode = {
  type: 'link',
  url: 'https://example.com/details',
  futureLink: { keep: true },
  children: [
    { type: 'media', mediaType: 'IMAGE', src: 'https://example.com/image.png' },
  ],
};

afterEach(() => jest.restoreAllMocks());

it.each([false, true])(
  'isolates text input and caret updates (nested: %s)',
  async nested => {
    jest
      .spyOn(jest.requireMock('react-native-reanimated'), 'useSharedValue')
      .mockImplementation(function useStableSharedValue(value: unknown) {
        return React.useRef({ value }).current;
      });
    jest
      .spyOn(jest.requireMock('react-native-gesture-handler'), 'usePanGesture')
      .mockImplementation(function useStablePanGesture(config: unknown) {
        return React.useMemo(() => ({}), [config]);
      });
    const ref = createRef<RichTextEditorHandle>();
    const view = render(
      <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
        <RichTextEditor
          ref={ref}
          initialBodyJson={body(
            nested
              ? [paragraph([text('First'), imageLink, text('Second')])]
              : [paragraph([text('First')]), paragraph([text('Second')])],
          )}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    const [input, other] = view.getAllByTestId(/^enriched-input-/);
    const otherId = other.props.testID;
    await act(async () => fireEvent(input, 'focus'));
    const order = mockBlockListRender.mock.calls.at(-1)?.[0];
    mockBlockListRender.mockClear();
    mockInputCommit.mockClear();

    fireEvent(input, 'changeHtml', '<p>First edited</p>');
    fireEvent(input, 'changeSelection', { start: 12, end: 12 });

    expect(mockBlockListRender).not.toHaveBeenCalled();
    expect(mockInputCommit.mock.calls.map(([id]) => id)).not.toContain(
      otherId.replace('enriched-input-', ''),
    );
    if (!nested)
      expect(order?.[0].getSnapshot().data.text).toBe('First edited');
    else expect(await ref.current?.prepareSave()).toContain(' edited');
  },
);

it('publishes native edits and undo without encoding until a snapshot is read', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const onDocumentChange = jest.fn();
  const serialize = jest.spyOn(
    documentSerialization,
    'buildBodyJsonFromEditorBlocks',
  );
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([
          paragraph([text('Draft')]),
          paragraph([text('Other')]),
        ])}
        autoFocusEmpty={false}
        onDocumentChange={onDocumentChange}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const [input] = view.getAllByTestId(/^enriched-input-/);
  fireEvent(input, 'focus');
  const [order] = mockBlockListRender.mock.lastCall!;
  const [active, sibling] = order as BlockInstance<EditorTextBlock>[];
  const changed = jest.fn();
  const siblingChanged = jest.fn();
  const unsubscribe = active.subscribe(changed);
  const unsubscribeSibling = sibling.subscribe(siblingChanged);
  mockBlockListRender.mockClear();
  fireEvent(input, 'changeHtml', '<p>Draft edited</p>');
  expect(onDocumentChange.mock.calls.at(-1)?.[0].getBlocks()[0]).toEqual(
    expect.objectContaining({
      data: expect.objectContaining({ text: 'Draft edited' }),
    }),
  );
  expect(active.getSnapshot().data.text).toBe('Draft edited');
  expect(changed).toHaveBeenCalledTimes(1);
  expect(siblingChanged).not.toHaveBeenCalled();
  expect(mockBlockListRender).not.toHaveBeenCalled();
  unsubscribe();
  unsubscribeSibling();
  expect(serialize).not.toHaveBeenCalled();
  const edited = ref.current!.getPendingBodyJson()!;
  const [editedBlock] = createEditorBlocksFromBodyJson(
    edited,
    null,
    createEditorWidgetRegistry(),
  ) as EditorTextBlock[];
  expect(editedBlock.data.text).toBe('Draft edited');
  expect(ref.current?.getPendingBodyJson()).toBe(edited);
  expect(serialize).toHaveBeenCalledTimes(1);

  await act(async () => {
    ref.current?.undo();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  expect(onDocumentChange.mock.calls.at(-1)?.[0].getBlocks()[0]).toEqual(
    expect.objectContaining({
      data: expect.objectContaining({ text: 'Draft' }),
    }),
  );
  expect(serialize).toHaveBeenCalledTimes(1);
  expect(ref.current?.getPendingBodyJson()).toContain('"text":"Draft"');
});

it('restores stored draft data into block instances and saves the restored order', async () => {
  const ref = createRef<RichTextEditorHandle>();
  render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([paragraph([text('Published')])])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const [initialOrder] = mockBlockListRender.mock.lastCall!;

  await act(async () => {
    expect(
      ref.current!.restoreFromBodyJson(
        body([
          paragraph([text('Draft first')]),
          paragraph([text('Draft second')]),
        ]),
      ),
    ).toBe(true);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });

  const [restoredOrder] = mockBlockListRender.mock.lastCall!;
  expect(restoredOrder).not.toBe(initialOrder);
  expect(
    (restoredOrder as BlockInstance<EditorTextBlock>[]).map(
      block => block.getSnapshot().data.text,
    ),
  ).toEqual(['Draft first', 'Draft second']);
  expect(ref.current?.canUndo()).toBe(false);
  const saved = JSON.parse(await ref.current!.prepareSave());
  expect(
    saved.root.children.map((node: RichTextNode) => node.children?.[0].text),
  ).toEqual(['Draft first', 'Draft second']);
});

it('passes the editing block instance to its read-only embed projection', () => {
  let projected: ReturnType<typeof useRteWidget>['currentBlock'];
  function Probe() {
    const { currentBlock, mode } = useRteWidget();
    if (mode === 'view') projected = currentBlock;
    return null;
  }
  const definitions = [
    ...editorWidgetDefinitions,
    createRteWidgetDefinition({
      key: 'instance-projection-probe',
      wireType: 'instance-projection-probe',
      component: Probe,
    }),
  ];
  render(
    <RteDefinitionsProvider definitions={definitions}>
      <RichTextEditor
        initialBodyJson={body([
          { type: 'embed', sourceNode: { type: 'instance-projection-probe' } },
        ])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const [order] = mockBlockListRender.mock.lastCall!;
  expect(projected).toBeInstanceOf(BlockInstance);
  expect(projected).toBe(order[0]);
});

it('keeps a deleted token row focused and restores its mounted input on undo after blur', async () => {
  const replaceDocument = jest.spyOn(
    EnrichedTextSurface.prototype,
    'replaceDocument',
  );
  const ref = createRef<RichTextEditorHandle>();
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([
          paragraph([text('Best,')]),
          paragraph([{ type: 'variable', variableName: 'shop_name' }]),
        ])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const input = view.getAllByTestId(/^enriched-input-/)[1];
  fireEvent(input, 'focus');
  expect(view.getByLabelText('Drag block')).toBeTruthy();
  // Removing the atomic token arrives as a native replacement change.
  fireEvent(input, 'changeHtml', '');
  expect(view.getByLabelText('Drag block')).toBeTruthy();
  expect(ref.current!.getPendingBodyJson()).not.toContain('shop_name');
  expect(ref.current!.canUndo()).toBe(true);

  fireEvent(input, 'blur');
  replaceDocument.mockClear();
  await act(async () => {
    expect(ref.current!.undo()).toBe(true);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  expect(replaceDocument).toHaveBeenCalledWith(
    expect.objectContaining({
      runs: expect.arrayContaining([
        expect.objectContaining({ protectedToken: 'shop_name' }),
      ]),
    }),
    expect.anything(),
  );
  expect(await ref.current!.prepareSave()).toContain('shop_name');
});

it('does not snap a new prefix caret into stale protected-token run offsets', async () => {
  const setSelection = jest.spyOn(
    EnrichedTextSurface.prototype,
    'setSelection',
  );
  const ref = createRef<RichTextEditorHandle>();
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([
          paragraph([{ type: 'variable', variableName: 'shop_name' }]),
        ])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const input = view.getByTestId(/^enriched-input-/);
  fireEvent(input, 'focus');
  setSelection.mockClear();
  fireEvent(input, 'changeSelection', { start: 1, end: 1 });
  fireEvent(
    input,
    'changeHtml',
    '<p>G<span data-variable="shop_name">[Shop name]</span></p>',
  );
  expect(setSelection).not.toHaveBeenCalled();
  const [saved] = JSON.parse(await ref.current!.prepareSave()).root.children;
  expect(saved.children).toMatchObject([
    { text: 'G' },
    { variableName: 'shop_name' },
  ]);
});

it.each(['textStyle', 'style'] as const)(
  'preserves saved heading typography from %s in the input and when saving',
  async styleField => {
    const textStyle =
      'font-size: 14px; line-height: 26px; font-weight: 400; font-style: italic;';
    const ref = createRef<RichTextEditorHandle>();
    const view = render(
      <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
        <RichTextEditor
          ref={ref}
          initialBodyJson={body([
            {
              type: 'extended-heading',
              tag: 'h1',
              [styleField]: textStyle,
              children: [{ ...text('Custom title'), style: textStyle }],
            },
          ])}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );

    const input = view.getByTestId(/^enriched-input-/);
    expect(input.props.defaultStyle).toMatchObject({
      fontSize: 14,
      fontWeight: '400',
      lineHeight: 26,
    });
    expect(input.props.initialContent.text).toBe('Custom title');
    expect(input.props.initialContent.styles[0]).toMatchObject({
      range: { start: 0, end: 12 },
      style: { italic: true, bold: false },
    });
    const [saved] = JSON.parse(await ref.current!.prepareSave()).root.children;
    expect(saved.tag).toBe('h1');
    expect(saved[styleField]).toContain(textStyle);
    expect(saved.children[0].style).toContain('font-size: 14px');
    expect(saved.children[0].format & 1).toBe(0);
  },
);

it('applies heading overrides to the styled text without leaking into the next run', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([
          {
            type: 'extended-heading',
            tag: 'h1',
            format: 1,
            children: [
              {
                ...text('Small'),
                style:
                  'font-size: 14px; line-height: 26px; font-weight: 400; font-style: italic;',
              },
              text('Default'),
            ],
          },
        ])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );

  const input = view.getByTestId(/^enriched-input-/);
  expect(input.props.initialContent).toMatchObject({
    text: 'SmallDefault',
    styles: [
      {
        range: { start: 0, end: 5 },
        style: { fontSize: 14, italic: true, bold: false },
      },
      { range: { start: 5, end: 12 }, style: { fontSize: 30, bold: true } },
    ],
  });
  const [heading] = JSON.parse(await ref.current!.prepareSave()).root.children;
  expect(heading.tag).toBe('h1');
  const [small, inherited] = heading.children;
  expect(small.style).toContain('font-size: 14px');
  expect(small.style).toContain('font-weight: 400');
  expect(inherited.style).toContain('font-size: 30px');
  expect(inherited.style).toContain('font-weight: 700');
});

it.each(['Enter', 'Insert'])(
  'keeps unrelated inputs quiet after %s',
  async action => {
    // The shared setup returns fresh objects on each render. Match the native
    // hooks here so the probe measures editor invalidation, not mock churn.
    jest
      .spyOn(jest.requireMock('react-native-reanimated'), 'useSharedValue')
      .mockImplementation(function useStableSharedValue(value: unknown) {
        return React.useRef({ value }).current;
      });
    jest
      .spyOn(jest.requireMock('react-native-gesture-handler'), 'usePanGesture')
      .mockImplementation(function useStablePanGesture(config: unknown) {
        return React.useMemo(() => ({}), [config]);
      });
    const ref = createRef<RichTextEditorHandle>();
    const view = render(
      <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
        <RichTextEditor
          ref={ref}
          initialBodyJson={body([
            ...Array.from({ length: 12 }, (_, index) => ({
              type: 'katana-paragraph',
              children: [text(`Paragraph ${index}`)],
            })),
            {
              type: 'katana-table',
              children: [
                {
                  type: 'katana-table-row',
                  children: [
                    {
                      type: 'katana-table-cell',
                      children: [paragraph([text('Cell A')])],
                    },
                    {
                      type: 'katana-table-cell',
                      children: [paragraph([text('Cell B')])],
                    },
                  ],
                },
              ],
            },
          ])}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    const inputs = view.getAllByTestId(/^enriched-input-/);
    expect(inputs).toHaveLength(14);
    // Insert moves focus to the existing paragraph immediately after the divider.
    const untouched = new Set(
      inputs
        .slice(action === 'Insert' ? 2 : 1)
        .map(input => input.props.testID.replace('enriched-input-', '')),
    );
    await act(async () => fireEvent(inputs[0], 'focus'));
    mockInputCommit.mockClear();
    mockInputMount.mockClear();

    await act(async () => {
      if (action === 'Enter')
        fireEvent(inputs[0], 'keyboardAction', { key: 'Enter' });
      else
        view
          .UNSAFE_getByType(EditorInsertBlockDrawer)
          .props.onSelect('divider');
    });

    const committed = new Set(mockInputCommit.mock.calls.map(([id]) => id));
    const untouchedCommits = [...committed].filter(id => untouched.has(id));
    if (action === 'Insert') {
      expect(view.getByTestId(inputs[1].props.testID).props.autoFocus).toBe(
        true,
      );
    } else {
      expect(mockInputMount.mock.calls).toEqual([[expect.any(String), true]]);
    }
    expect(
      JSON.parse(await ref.current!.prepareSave()).root.children,
    ).toHaveLength(14);
    expect(untouchedCommits).toHaveLength(0);
  },
);

it.each([3, 6])(
  'publishes an Enter split at offset %s with focus and one undo entry',
  async offset => {
    const replaceDocument = jest.spyOn(
      EnrichedTextSurface.prototype,
      'replaceDocument',
    );
    const ref = createRef<RichTextEditorHandle>();
    const view = render(
      <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
        <RichTextEditor
          ref={ref}
          initialBodyJson={body([paragraph([text('abcdef')])])}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    const input = view.getByTestId(/^enriched-input-/);
    fireEvent(input, 'focus');
    fireEvent(input, 'changeSelection', { start: offset, end: offset });
    const original = await ref.current!.prepareSave();
    mockInputMount.mockClear();

    fireEvent(input, 'keyboardAction', { key: 'Enter' });
    expect(mockInputMount.mock.calls).toEqual([[expect.any(String), true]]);
    if (offset === 3) {
      expect(replaceDocument).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'abc' }),
      );
    } else {
      expect(replaceDocument).not.toHaveBeenCalled();
    }
    expect(view.getAllByTestId(/^enriched-input-/)).toHaveLength(2);

    act(() => expect(ref.current!.undo()).toBe(true));
    expect(view.getAllByTestId(/^enriched-input-/)).toHaveLength(1);
    expect(ref.current!.getPendingBodyJson()).toBe(original);
    expect(ref.current!.canUndo()).toBe(false);
  },
);

it('inserts configured media in order and undoes the batch together', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialPlainText="Body"
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const image = {
    type: 'media',
    mediaType: 'IMAGE',
    mediaSrc: 'https://example.com/photo.jpg',
    width: '100%',
    height: '100%',
    version: 2,
  };
  const video = {
    ...image,
    mediaType: 'VIDEO',
    mediaSrc: 'https://example.com/video.mp4',
  };
  await act(async () => {
    fireEvent(view.getByTestId(/^enriched-input-/), 'focus');
    view
      .UNSAFE_getByType(EditorInsertBlockDrawer)
      .props.onSelect('media', image, video);
  });
  const media = async () =>
    JSON.parse(await ref.current!.prepareSave()).root.children.filter(
      (node: { type: string }) => node.type === 'media',
    );
  const [first, second] = await media();
  expect(first).toMatchObject(image);
  expect(second).toMatchObject(video);
  expect(first.id).not.toBe(second.id);
  await act(async () => {
    expect(ref.current!.undo()).toBe(true);
  });
  expect(await media()).toEqual([]);
});

it('selects a configured carousel on insert so its edit menu is available', async () => {
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor initialPlainText="Body" autoFocusEmpty={false} />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  await act(async () => {
    fireEvent(view.getByTestId(/^enriched-input-/), 'focus');
    view
      .UNSAFE_getByType(EditorInsertBlockDrawer)
      .props.onSelect('media-carousel', {
        type: 'media-carousel',
        media: [{ mediaSrc: 'https://example.com/carousel.jpg' }],
      });
  });
  expect(view.getByTestId('media-carousel')).toBeTruthy();
  expect(view.getByLabelText('Edit block')).toBeTruthy();
});

it('selects, reorders and deletes individual carousel images through editor history', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const items = ['a', 'b', 'c'].map(id => ({
    id,
    mediaSrc: `https://example.com/${id}.jpg`,
    extraImageField: id,
  }));
  const view = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([{ type: 'media-carousel', media: items }])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const strip = () =>
    view
      .UNSAFE_getAllByType(SortableBlockList)
      .find(instance => instance.props.horizontalViewport)!;
  const second = within(view.getAllByTestId('media-carousel-item')[1]);
  const frame = second
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onTouchEndCapture)!;
  const touch = { nativeEvent: { pageX: 40, pageY: 40 } };
  fireEvent(frame, 'touchStartCapture', touch);
  fireEvent(frame, 'touchEndCapture', touch);
  expect(second.getByLabelText('Edit block')).toBeTruthy();
  expect(second.getByLabelText('Delete image')).toBeTruthy();

  const savedCarousel = async () =>
    JSON.parse(await ref.current!.prepareSave()).root.children.find(
      (node: RichTextNode) => node.type === 'media-carousel',
    );
  await act(async () => strip().props.onDrop('b', 1));
  expect((await savedCarousel()).media).toEqual([items[0], items[2], items[1]]);
  fireEvent.press(view.getByLabelText('Delete image'));
  expect(await savedCarousel()).toMatchObject({
    media: [items[0], items[2]],
    overrideCarousel: true,
  });
  await act(async () => {
    expect(ref.current!.undo()).toBe(true);
  });
  expect((await savedCarousel()).media).toEqual([items[0], items[2], items[1]]);
});

it.each(['', 'Body'])(
  'keeps the current input mounted when Enter leaves an empty first half (%j)',
  async initialPlainText => {
    const view = render(
      <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
        <RichTextEditor
          initialPlainText={initialPlainText}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    const input = view.getByTestId(/^enriched-input-/);
    const inputId = input.props.testID;
    await act(async () => {
      fireEvent(input, 'focus');
      fireEvent(input, 'changeSelection', { start: 0, end: 0 });
      fireEvent(input, 'keyboardAction', { key: 'Enter' });
    });

    expect(view.getAllByTestId(/^enriched-input-/)).toHaveLength(2);
    expect(view.getByTestId(inputId)).toBe(input);
  },
);

it('preserves a nested heading wire alias after native editing', async () => {
  function Content() {
    const edit = useRteEditContext<{ sourceNode: RichTextNode }>();
    return (
      <RteText
        mode="edit"
        content={{ kind: 'nodes', nodes: edit.data.sourceNode.children ?? [] }}
        onChange={({ nodes }, options) =>
          edit.updateData(
            current => ({
              ...current,
              sourceNode: { ...edit.data.sourceNode, children: nodes },
            }),
            options,
          )
        }
      />
    );
  }
  const definition = createRteWidgetDefinition({
    key: 'source-test',
    wireType: 'source-test',
    component: Content,
  });
  const ref = createRef<RichTextEditorHandle>();
  const result = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextEditor
        ref={ref}
        autoFocusEmpty={false}
        initialBodyJson={body([
          {
            type: 'source-test',
            children: [
              {
                type: 'extended-heading',
                tag: 'h2',
                futureHeading: { keep: true },
                children: [text('Initial')],
              },
            ],
          },
        ])}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  await act(async () =>
    fireEvent(
      result.getByTestId(/^enriched-input-.*\/content\/content-/),
      'changeHtml',
      '<html><h2><b>Edited</b></h2></html>',
    ),
  );
  const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0]
    .children[0];
  expect(saved).toMatchObject({
    type: 'extended-heading',
    tag: 'h2',
    children: [{ text: 'Edited' }],
  });
});

it('edits both text segments around a block Link and restores the original paragraph through Undo/Redo', async () => {
  const ref = createRef<RichTextEditorHandle>();
  const source = paragraph([text('Before'), imageLink, text('After')]);
  const result = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([source])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  expect(result.getAllByTestId(/^enriched-input-/)).toHaveLength(2);
  expect(result.getByTestId('link-media')).toBeTruthy();
  await act(async () => {
    fireEvent(
      result.getAllByTestId(/^enriched-input-/)[0],
      'changeHtml',
      '<p>Edited before</p>',
    );
  });
  const saved = JSON.parse(await ref.current!.prepareSave());
  expect(saved.root.children).toHaveLength(1);
  expect(saved.root.children[0]).toMatchObject({
    type: 'katana-paragraph',
    id: 'paragraph-1',
    futureParagraph: { keep: true },
  });
  const children = saved.root.children[0].children as RichTextNode[];
  const linkIndex = children.findIndex(node => node.type === 'link');
  expect(
    children
      .slice(0, linkIndex)
      .map(node => node.text ?? '')
      .join(''),
  ).toBe('Edited before');
  expect(children[linkIndex]).toEqual(imageLink);
  expect(
    children
      .slice(linkIndex + 1)
      .map(node => node.text ?? '')
      .join(''),
  ).toBe('After');
  act(() => expect(ref.current!.undo()).toBe(true));
  expect(
    JSON.parse(await ref.current!.prepareSave()).root.children[0].children[0]
      .text,
  ).toBe('Before');
  act(() => expect(ref.current!.redo()).toBe(true));
  const redone = JSON.parse(await ref.current!.prepareSave()).root.children[0]
    .children as RichTextNode[];
  expect(
    redone
      .slice(
        0,
        redone.findIndex(node => node.type === 'link'),
      )
      .map(node => node.text ?? '')
      .join(''),
  ).toBe('Edited before');
});

it('keeps two same-label links in one input and dispatches the exact clicked raw node', async () => {
  const a: RichTextNode = {
    type: 'link',
    url: 'https://example.com/a',
    id: 'a',
    children: [text('Same')],
  };
  const b: RichTextNode = {
    type: 'link',
    url: 'https://example.com/b',
    id: 'b',
    custom: { keep: true },
    children: [text('Same')],
  };
  const onLinkPress = jest.fn();
  const ref = createRef<RichTextEditorHandle>();
  const result = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextEditor
        ref={ref}
        onLinkPress={onLinkPress}
        initialBodyJson={body([paragraph([a, text(' middle '), b])])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const inputs = result.getAllByTestId(/^enriched-input-/);
  expect(inputs).toHaveLength(1);
  const html = inputHtml(inputs[0]) as string;
  const keys = [...html.matchAll(/data-rte-link-id="([^"]+)"/g)].map(
    match => match[1],
  );
  expect(keys).toHaveLength(2);
  expect(keys[0]).not.toBe(keys[1]);
  fireEvent(inputs[0], 'linkPress', {
    id: keys[1],
    url: 'https://example.com/b',
    range: { start: 12, end: 16 },
  });
  expect(onLinkPress).toHaveBeenCalledWith({
    node: b,
    url: 'https://example.com/b',
  });
  await act(async () => {
    fireEvent(inputs[0], 'changeHtml', html.replace(' middle ', ' changed '));
  });
  const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0]
    .children;
  expect(saved[0]).toMatchObject(a);
  expect(saved[2]).toMatchObject(b);
  expect(saved[1].text).toBe(' changed ');
});

it('lets a custom block explicitly own an input and receive lossless nodes', async () => {
  function Content() {
    const edit = useRteEditContext<{ sourceNode: RichTextNode }>();
    return (
      <RteText
        mode="edit"
        content={{ kind: 'nodes', nodes: edit.data.sourceNode.children ?? [] }}
        onChange={({ nodes }, options) =>
          edit.updateData(
            current => ({
              ...current,
              sourceNode: { ...edit.data.sourceNode, children: nodes },
            }),
            options,
          )
        }
      />
    );
  }
  const definition = createRteWidgetDefinition({
    key: 'explicit-input',
    wireType: 'explicit-input',
    kind: 'block',
    component: Content,
  });
  const link: RichTextNode = {
    type: 'link',
    url: 'https://example.com/target',
    id: 'link-a',
    children: [text('Label')],
  };
  const source: RichTextNode = {
    type: 'explicit-input',
    custom: { keep: true },
    children: [link, text(' tail')],
  };
  const ref = createRef<RichTextEditorHandle>();
  const result = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([source])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const input = result.getByTestId(/^enriched-input-.*\/content\/content-/);
  const html = inputHtml(input) as string;
  expect(html.match(/<p\b/g)).toHaveLength(1);
  await act(async () => {
    fireEvent(input, 'changeHtml', html.replace('Label', 'Updated'));
  });
  const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0];
  expect(saved).toMatchObject({
    type: 'explicit-input',
    custom: { keep: true },
    children: [
      {
        type: 'link',
        id: 'link-a',
        url: 'https://example.com/target',
        children: [{ text: 'Updated' }],
      },
      { text: ' tail' },
    ],
  });
  await act(async () => {
    fireEvent(input, 'changeHtml', html.replace(' tail', '<br> tail'));
  });
  const multiline = JSON.parse(await ref.current!.prepareSave()).root
    .children[0];
  expect(multiline.children.map((node: RichTextNode) => node.type)).toEqual([
    'link',
    'linebreak',
    'extended-text',
  ]);
});

it.each(['bodyJson', 'runs', 'html'] as const)(
  'edits explicit %s input and restores its content with Undo/Redo',
  async kind => {
    function Content() {
      const edit = useRteEditContext<{ sourceNode: RichTextNode }>();
      return (
        <RteText
          mode="edit"
          content={edit.data.sourceNode.content as WidgetInputContent}
          onChange={(value, options) =>
            edit.updateData(
              current => ({
                ...current,
                sourceNode: {
                  ...edit.data.sourceNode,
                  content:
                    kind === 'bodyJson'
                      ? { kind, bodyJson: value.bodyJson }
                      : kind === 'runs'
                      ? { kind, runs: value.runs }
                      : { kind, html: value.html },
                },
              }),
              options,
            )
          }
        />
      );
    }
    const definition = createRteWidgetDefinition({
      key: 'input-test',
      wireType: 'input-test',
      component: Content,
    });
    const initial = body([
      { type: 'katana-paragraph', children: [text('Initial')] },
    ]);
    const runs = (
      createEditorBlocksFromBodyJson(
        initial,
        null,
        createEditorWidgetRegistry(),
      )[0] as EditorTextBlock
    ).data.runs;
    const content: WidgetInputContent =
      kind === 'bodyJson'
        ? { kind, bodyJson: initial }
        : kind === 'runs'
        ? { kind, runs }
        : { kind, html: '<p>Initial</p>' };
    const ref = createRef<RichTextEditorHandle>();
    const result = render(
      <RteDefinitionsProvider
        definitions={[...editorWidgetDefinitions, definition]}
      >
        <RichTextEditor
          ref={ref}
          initialBodyJson={body([{ type: 'input-test', content }])}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    const input = result.getByTestId(/^enriched-input-.*\/content\/content-/);
    fireEvent(input, 'focus');
    await act(async () => {
      fireEvent(input, 'changeHtml', '<p>Changed</p>');
    });
    expect(await ref.current!.prepareSave()).toContain('Changed');
    // Native initialContent stays fixed while the mounted input owns live edits.
    expect(
      result.getByTestId(/^enriched-input-.*\/content\/content-/).props
        .initialContent.text,
    ).toBe('Initial');
    act(() => expect(ref.current!.undo()).toBe(true));
    expect(
      inputHtml(result.getByTestId(/^enriched-input-.*\/content\/content-/)),
    ).toContain('Initial');
    act(() => expect(ref.current!.redo()).toBe(true));
    expect(
      inputHtml(result.getByTestId(/^enriched-input-.*\/content\/content-/)),
    ).toContain('Changed');
  },
);

it('switches explicit edit/view surfaces without losing content or adding history entries', async () => {
  function ToggleText() {
    const edit = useRteEditContext<{ sourceNode: RichTextNode }>();
    const [viewOnly, setViewOnly] = useState(false);
    const content = {
      kind: 'nodes' as const,
      nodes: edit.data.sourceNode.children ?? [],
    };
    return (
      <View>
        <Button
          title="Toggle text mode"
          onPress={() => setViewOnly(value => !value)}
        />
        {viewOnly ? (
          <RteText mode="view" content={content} />
        ) : (
          <RteText
            mode="edit"
            content={content}
            onChange={({ nodes }, options) =>
              edit.updateData(
                current => ({
                  ...current,
                  sourceNode: { ...edit.data.sourceNode, children: nodes },
                }),
                options,
              )
            }
          />
        )}
      </View>
    );
  }
  const definition = createRteWidgetDefinition({
    key: 'toggle-text',
    wireType: 'toggle-text',
    component: ToggleText,
  });
  const ref = createRef<RichTextEditorHandle>();
  const view = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([
          { type: 'toggle-text', children: [text('Original')] },
        ])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const inputs = () =>
    view.queryAllByTestId(/^enriched-input-.*\/content\/content-/);
  expect(inputs()).toHaveLength(1);
  fireEvent.press(view.getByText('Toggle text mode'));
  expect(inputs()).toHaveLength(0);
  expect(view.getByText('Original')).toBeTruthy();
  act(() => expect(ref.current!.undo()).toBe(false));
  fireEvent.press(view.getByText('Toggle text mode'));
  expect(inputs()).toHaveLength(1);
  act(() => fireEvent(inputs()[0], 'changeHtml', '<p>Edited</p>'));
  fireEvent.press(view.getByText('Toggle text mode'));
  expect(inputs()).toHaveLength(0);
  expect(view.getByText('Edited')).toBeTruthy();
  act(() => expect(ref.current!.undo()).toBe(true));
  expect(view.getByText('Original')).toBeTruthy();
  act(() => expect(ref.current!.redo()).toBe(true));
  expect(view.getByText('Edited')).toBeTruthy();
  fireEvent.press(view.getByText('Toggle text mode'));
  expect(inputs()).toHaveLength(1);
  expect(inputHtml(inputs()[0])).toContain('Edited');
  expect(await ref.current!.prepareSave()).toContain('Edited');
});

it('edits a componentless external inline in one input and preserves its node through Undo/Redo', async () => {
  const definition = createRteWidgetDefinition({
    key: 'annotation',
    wireType: 'annotation',
    kind: 'inline',
    decode: (node, context) => ({
      sourceNode: node,
      runs: (node.children ?? []).flatMap(child =>
        context.decode(child, context.parentNode, context.link, [
          ...(context.containers ?? []),
          { key: 'annotation-1', sourceNode: node },
        ]),
      ),
    }),
  });
  expect(definition.component).toBeUndefined();
  const annotation: RichTextNode = {
    type: 'annotation',
    id: 'annotation-1',
    future: { keep: true },
    children: [text('marked')],
  };
  const source = paragraph([text('Before '), annotation, text(' after')]);
  const ref = createRef<RichTextEditorHandle>();
  const result = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextEditor
        ref={ref}
        initialBodyJson={body([source])}
        autoFocusEmpty={false}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const inputs = result.getAllByTestId(/^enriched-input-/);
  expect(inputs).toHaveLength(1);
  const html = inputHtml(inputs[0]) as string;
  expect(html).toContain('marked');
  await act(async () => {
    fireEvent(inputs[0], 'changeHtml', html.replace('marked', 'updated'));
  });
  const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0];
  expect(saved.children[1]).toMatchObject({
    type: 'annotation',
    id: 'annotation-1',
    future: { keep: true },
    children: [{ text: 'updated' }],
  });
  act(() => expect(ref.current!.undo()).toBe(true));
  expect(await ref.current!.prepareSave()).toContain('marked');
  act(() => expect(ref.current!.redo()).toBe(true));
  expect(await ref.current!.prepareSave()).toContain('updated');
});

it('renders a componentless inline with its registered runs projection in view mode', () => {
  const definition = createRteWidgetDefinition({
    key: 'annotation',
    wireType: 'annotation',
    kind: 'inline',
    decode: (node, context) => ({
      sourceNode: node,
      runs: (node.children ?? []).flatMap(child => context.decode(child)),
    }),
  });
  const result = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextRenderer
        bodyJson={body([
          paragraph([
            { type: 'annotation', children: [text('Visible annotation')] },
          ]),
        ])}
      />
    </RteDefinitionsProvider>,
  );
  expect(result.getByText('Visible annotation')).toBeTruthy();
});

it('inherits heading typography for componentless inline runs without changing stored node fields', () => {
  const result = render(
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RichTextRenderer
        bodyJson={body([
          {
            type: 'heading',
            tag: 'h1',
            style: 'color: #ff0000;',
            children: [{ type: 'hashtag', text: '#topic' }],
          },
        ])}
      />
    </RteDefinitionsProvider>,
  );
  expect(result.getByText('#topic').props.style).toMatchObject({
    color: '#ff0000',
    fontWeight: '700',
    fontSize: HEADING_TEXT_STYLE_MAP.h1.fontSize,
  });
});

it('uses the same external decode/encode pair for editable inline data stored outside text/children', async () => {
  const encode = jest.fn(({ sourceNode, runs }) => ({
    type: 'inline-payload',
    payload: runs.map((run: { text: string }) => run.text).join(''),
    future: sourceNode.future,
  }));
  const definition = createRteWidgetDefinition({
    key: 'inline-payload',
    wireType: 'inline-payload',
    kind: 'inline',
    decode: (node, context) => ({
      sourceNode: node,
      runs: [
        {
          text: String(node.payload),
          style: context.style ?? DEFAULT_EDITOR_TEXT_STYLE,
        },
      ],
    }),
    encode,
  });
  const ref = createRef<RichTextEditorHandle>();
  const result = render(
    <RteDefinitionsProvider
      definitions={[...editorWidgetDefinitions, definition]}
    >
      <RichTextEditor
        ref={ref}
        autoFocusEmpty={false}
        initialBodyJson={body([
          paragraph([
            {
              type: 'inline-payload',
              payload: 'Before',
              future: { keep: true },
            },
          ]),
        ])}
      />
    </RteDefinitionsProvider>,
    { wrapper: withPortalHost },
  );
  const input = result.getByTestId(/^enriched-input-/);
  expect(inputHtml(input)).toContain('Before');
  await act(async () => {
    fireEvent(input, 'changeHtml', inputHtml(input).replace('Before', 'After'));
  });
  const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0]
    .children[0];
  expect(encode).toHaveBeenCalled();
  expect(saved).toEqual({
    type: 'inline-payload',
    payload: 'After',
    future: { keep: true },
  });
  act(() => {
    ref.current!.undo();
  });
  expect(await ref.current!.prepareSave()).toContain('Before');
  act(() => {
    ref.current!.redo();
  });
  expect(await ref.current!.prepareSave()).toContain('After');
});
