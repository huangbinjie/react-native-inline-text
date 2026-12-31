import { useTextToolbarState } from 'react-native-block-editor/controls';
import type { EditorCommandsContextValue } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import React, { useEffect } from 'react';
import {
  EditorBlockRegistryProvider,
  useBlockRegistry,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorCommandsProvider } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import type { WidgetRuntimeContext } from 'react-native-block-editor/editor/core/registry/types';
import { EditableTextRegionController } from 'react-native-block-editor/editor/core/runtime/EditableTextRegionController';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { TextWidgetInput } from '@rte-test/core/text/TextWidget';

import { EditorTextToolbar } from "@test-harness/ui/EditorTextToolbar";
import { TextWidget } from "@package-test/components/molecules/editor-widgets/text/TextNodeEditor";
import type { EditorTextBlockData } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../../jest/rteRegistry";
import {
  act,
  fireEvent,
  render,
  waitFor,
} from "../../../../jest/rteRender";
import { parseEnrichedHtmlToTextBlock } from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";

const mockNativeMethods = {
  blur: jest.fn(),
  focus: jest.fn(),
  setCaretFromPoint: jest.fn(),
  setSelection: jest.fn(),
  replaceDocument: jest.fn(),
  setTextAlignment: jest.fn(),
  toggleBold: jest.fn(),
  toggleItalic: jest.fn(),
  toggleStrikeThrough: jest.fn(),
  toggleUnderline: jest.fn(),
};

type InputProps = React.ComponentProps<
  typeof import('@rte-test/core/text/InlineTextInput').InlineTextInput
>;
let latestEnrichedInputProps:
  | (InputProps & { onChangeHtml: (html: string) => void })
  | null = null;

jest.mock('@rte-test/core/text/InlineTextInput', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    InlineTextInput: React.forwardRef(
      (
        props: React.ComponentProps<
          typeof import('@rte-test/core/text/InlineTextInput').InlineTextInput
        >,
        ref: unknown,
      ) => {
        const {
          emitFixtureHtml,
        } = require("../../../../jest/inlineTextFixtures");
        latestEnrichedInputProps = {
          ...props,
          onChangeHtml: html => emitFixtureHtml(props, html),
        };
        React.useImperativeHandle(ref, () => mockNativeMethods, []);
        return React.createElement(View, { testID: props.testID });
      },
    ),
  };
});

function makeData(): EditorTextBlockData {
  return {
    runs: [
      {
        link: null,
        style: DEFAULT_EDITOR_TEXT_STYLE,
        text: 'Tap here',
      },
    ],
    style: DEFAULT_EDITOR_TEXT_STYLE,
    text: 'Tap here',
  };
}

function RegistryProbe({
  onReady,
}: {
  onReady: (registry: ReturnType<typeof useBlockRegistry>) => void;
}) {
  const registry = useBlockRegistry();
  useEffect(() => {
    onReady(registry);
  }, [onReady, registry]);
  return null;
}

describe('TextWidget WYSIWYG entry interaction', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    latestEnrichedInputProps = null;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('sends one native command to position the caret and focus when tapping inactive text', async () => {
    const registry: { current: ReturnType<typeof useBlockRegistry> | null } = { current: null };
    const commands: EditorCommandsContextValue = {
      blocks: [],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: null,
      setFocusedBlockId: jest.fn((id: string | null) => registry.current?.setFocusedId(id)),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(),
    };
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    const renderTextWidget = (isEditing: boolean) => (
      <EditorBlockRegistryProvider>
        <RegistryProbe onReady={nextRegistry => (registry.current = nextRegistry)} />
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={makeData()}
            isSelected={isEditing}
            getData={() => makeData()}
            updateData={jest.fn()}
            runtime={runtime}
            input={{
              textBlockProps: {
                isEditingText: isEditing,
                onSelect: jest.fn(),
              },
            }}
          />
          <EditorTextToolbar mode="inline" />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>
    );

    const view = render(renderTextWidget(false));

    const interceptor = await waitFor(() =>
      view.getByTestId('text-widget-touch-interceptor-text-1'),
    );

    fireEvent.press(interceptor, {
      nativeEvent: { locationX: 42, locationY: 18 },
    });

    act(() => {
      view.rerender(renderTextWidget(true));
    });
    expect(mockNativeMethods.setCaretFromPoint).toHaveBeenCalledWith(42, 18);

    act(() => {
      jest.runAllTimers();
    });

    expect(commands.setFocusedBlockId).toHaveBeenCalledWith('text-1');
    expect(registry.current?.focusedId).toBe('text-1');
    expect(registry.current?.focusedData?.text).toBe('Tap here');
    expect(registry.current?.focusedSelection).toEqual({ end: 0, start: 0 });
    expect(mockNativeMethods.focus).not.toHaveBeenCalled();
    expect(mockNativeMethods.setCaretFromPoint).toHaveBeenCalledTimes(1);
    expect(view.getByLabelText('Bold')).toBeTruthy();
  });

  it('keeps selected text out of editing after focus clears and accepts the next native focus', () => {
    const registry: { current: ReturnType<typeof useBlockRegistry> | null } = { current: null };
    const data = makeData();
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;
    const onSelect = jest.fn((id: string | null) => registry.current?.setFocusedId(id));
    function SelectedText() {
      const currentRegistry = useBlockRegistry();
      return (
        <EditorCommandsProvider
          value={{
            blocks: [{ id: 'text-1', widgetKey: 'text', data }],
            deleteSelectedBlock: jest.fn(),
            moveBlock: jest.fn(),
            focusNonTextBlock: jest.fn(),
            focusedBlockId: currentRegistry.focusedId,
            setFocusedBlockId: currentRegistry.setFocusedId,
            setHasChangesTrue: jest.fn(),
            updateBlocks: jest.fn(),
          }}
        >
          <TextWidget
            mode="edit"
            data={data}
            isSelected
            getData={() => data}
            updateData={jest.fn()}
            runtime={runtime}
            input={{
              textBlockProps: {
                isEditingText: currentRegistry.focusedId === 'text-1',
                onSelect,
                onStopEditingText: () => currentRegistry.setFocusedId(null),
              },
            }}
          />
        </EditorCommandsProvider>
      );
    }
    const view = render(
      <EditorBlockRegistryProvider>
        <RegistryProbe onReady={nextRegistry => (registry.current = nextRegistry)} />
        <SelectedText />
      </EditorBlockRegistryProvider>,
    );
    const interceptorId = 'text-widget-touch-interceptor-text-1';
    expect(latestEnrichedInputProps?.autoFocus).toBe(false);
    expect(view.getByTestId(interceptorId)).toBeTruthy();

    act(() => latestEnrichedInputProps?.onFocus?.());
    expect(onSelect).toHaveBeenCalledWith('text-1');
    expect(registry.current?.focusedId).toBe('text-1');
    expect(latestEnrichedInputProps?.autoFocus).toBe(true);
    expect(view.queryByTestId(interceptorId)).toBeNull();

    act(() => registry.current?.setFocusedId(null));
    expect(latestEnrichedInputProps?.autoFocus).toBe(false);
    expect(view.getByTestId(interceptorId)).toBeTruthy();

    act(() => latestEnrichedInputProps?.onFocus?.());
    expect(latestEnrichedInputProps?.autoFocus).toBe(true);
    act(() => latestEnrichedInputProps?.onBlur?.());
    expect(registry.current?.focusedId).toBeNull();
    expect(latestEnrichedInputProps?.autoFocus).toBe(false);
    expect(view.getByTestId(interceptorId)).toBeTruthy();
  });

  it('pushes the reconciled data and caret immediately after native text input', async () => {
    const blackStyle = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#000000' };
    const blueStyle = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#0057ff' };
    const initialData: EditorTextBlockData = {
      runs: [
        { link: null, style: blackStyle, text: 'AA' },
        { link: null, style: blueStyle, text: 'BB' },
      ],
      style: blackStyle,
      text: 'AABB',
    };
    let currentData = initialData;
    const registry: { current: ReturnType<typeof useBlockRegistry> | null } = { current: null };
    const commands: EditorCommandsContextValue = {
      blocks: [{ data: initialData, id: 'text-1', widgetKey: 'text' as const }],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: 'text-1',
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(),
    };
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    const renderTextWidget = () => (
      <EditorBlockRegistryProvider>
        <RegistryProbe onReady={nextRegistry => (registry.current = nextRegistry)} />
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={currentData}
            isSelected
            getData={() => currentData}
            updateData={updater => {
              currentData = updater(currentData);
              commands.blocks[0] = { ...commands.blocks[0], data: currentData };
              return true;
            }}
            runtime={runtime}
            input={{
              textBlockProps: {
                onSelect: jest.fn(),
              },
            }}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>
    );

    render(renderTextWidget());

    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onFocus?.();
    });

    await waitFor(() => expect(registry.current?.focusedId).toBe('text-1'));

    act(() => {
      latestEnrichedInputProps?.onChangeSelection?.({ end: 4, start: 4 });
    });

    expect(registry.current?.focusedSelection).toEqual({ end: 4, start: 4 });

    act(() => {
      latestEnrichedInputProps?.onChangeHtml?.(
        '<p>AA<span style="color: #0057ff">BBx</span></p>',
      );
    });

    expect(currentData.text).toBe('AABBx');
    expect(currentData.runs.at(-1)).toMatchObject({
      style: { color: '#0057ff' },
      text: 'BBx',
    });
    expect(registry.current?.focusedData?.text).toBe('AABBx');
    expect(registry.current?.focusedSelection).toEqual({ end: 5, start: 5 });

    act(() => {
      latestEnrichedInputProps?.onChangeHtml?.(
        '<p>AA<span style="color: #0057ff">BBx </span></p>',
      );
    });

    expect(currentData.runs.at(-1)).toMatchObject({
      style: { color: '#0057ff' },
      text: 'BBx ',
    });

    act(() => {
      latestEnrichedInputProps?.onChangeHtml?.(
        '<p>AA<span style="color: #0057ff">BBx</span></p>',
      );
    });

    expect(currentData.runs.at(-1)).toMatchObject({
      style: { color: '#0057ff' },
      text: 'BBx',
    });
  });

  it('keeps a typed suffix outside a protected variable run', async () => {
    const protectedStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      color: '#e91e63',
    };
    const initialData: EditorTextBlockData = {
      runs: [
        { link: null, style: DEFAULT_EDITOR_TEXT_STYLE, text: 'Hi ' },
        {
          link: null,
          protectedToken: 'first_name',
          style: protectedStyle,
          text: '[First name]',
        },
      ],
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: 'Hi [First name]',
    };
    let currentData = initialData;
    const commands: EditorCommandsContextValue = {
      blocks: [{ data: initialData, id: 'text-1', widgetKey: 'text' as const }],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: 'text-1',
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(),
    };
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    render(
      <EditorBlockRegistryProvider>
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={currentData}
            isSelected
            getData={() => currentData}
            updateData={updater => {
              currentData = updater(currentData);
              commands.blocks[0] = { ...commands.blocks[0], data: currentData };
              return true;
            }}
            runtime={runtime}
            input={{
              textBlockProps: { onSelect: jest.fn() },
            }}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );

    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onChangeHtml?.(
        '<html><p>Hi <span data-variable="first_name">[First name]</span>g</p></html>',
      );
    });

    expect(currentData.runs).toEqual([
      expect.objectContaining({ text: 'Hi ' }),
      expect.objectContaining({
        protectedToken: 'first_name',
        text: '[First name]',
      }),
      expect.objectContaining({
        protectedToken: null,
        style: expect.objectContaining({ color: undefined }),
        text: 'g',
      }),
    ]);
  });

  it('deletes the whole trailing variable using native visible range when JS selection is stale', async () => {
    const initialData: EditorTextBlockData = {
      runs: [
        { link: null, style: DEFAULT_EDITOR_TEXT_STYLE, text: 'Best,\n' },
        {
          link: null,
          protectedToken: 'shop_name',
          style: { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true },
          text: '[Shop name]',
        },
      ],
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: 'Best,\n[Shop name]',
    };
    let currentData = initialData;
    const commands: EditorCommandsContextValue = {
      blocks: [{ data: initialData, id: 'text-1', widgetKey: 'text' as const }],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: 'text-1',
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(
        (
          updater: (blocks: typeof commands.blocks) => typeof commands.blocks,
        ) => {
          commands.blocks = updater(commands.blocks);
          currentData = (commands.blocks[0]?.data as EditorTextBlockData | undefined) ?? currentData;
        },
      ),
    };
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    render(
      <EditorBlockRegistryProvider>
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={currentData}
            isSelected
            getData={() => makeData()}
            updateData={updater => {
              currentData = updater(currentData);
              return true;
            }}
            runtime={runtime}
            input={{
              textBlockProps: { onSelect: jest.fn() },
            }}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );
    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onFocus?.();
      latestEnrichedInputProps?.onChangeSelection?.({ start: 0, end: 0 });
      latestEnrichedInputProps?.onDocumentChange?.({
        text: 'Best,\n',
        runs: [initialData.runs[0]],
        selection: { start: 6, end: 6 },
      });
    });
    expect(currentData.text).toBe('Best,\n');
    expect(currentData.runs.some(run => run.protectedToken)).toBe(false);
  });

  it('marks the editor dirty when deleting an empty paragraph', async () => {
    const emptyBlockData: EditorTextBlockData = {
      runs: [
        {
          link: null,
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: '',
        },
      ],
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: '',
    };
    const previousBlock = {
      data: makeData(),
      id: 'text-1',
      widgetKey: 'text' as const,
    };
    const emptyBlock = {
      data: emptyBlockData,
      id: 'text-2',
      widgetKey: 'text' as const,
    };
    const commands: EditorCommandsContextValue = {
      blocks: [previousBlock, emptyBlock],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: 'text-2',
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(
        (
          updater: (blocks: typeof commands.blocks) => typeof commands.blocks,
        ) => {
          commands.blocks = updater(commands.blocks);
        },
      ),
    };
    const runtime = {
      blockId: 'text-2',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    render(
      <EditorBlockRegistryProvider>
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={emptyBlockData}
            isSelected
            getData={() => makeData()}
            updateData={jest.fn()}
            runtime={runtime}
            input={{
              textBlockProps: {
                onSelect: jest.fn(),
              },
            }}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );

    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onKeyboardAction?.({ key: 'Backspace', shiftKey: false, selection: { start: 0, end: 0 } });
      jest.runAllTimers();
    });

    expect(commands.setHasChangesTrue).toHaveBeenCalledTimes(1);
    expect(commands.updateBlocks).toHaveBeenCalledTimes(1);
    expect(commands.blocks).toEqual([previousBlock]);
  });

  it('keeps the title input style when deleting after paragraph-to-title conversion', async () => {
    const titleStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      fontSize: 30,
      lineHeight: 42,
    };
    const paragraphStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };
    let currentData: EditorTextBlockData = {
      heading: 'h1',
      runs: [{ link: null, style: titleStyle, text: 'Title' }],
      style: paragraphStyle,
      text: 'Title',
    };
    const commands: EditorCommandsContextValue = {
      blocks: [{ data: currentData, id: 'text-1', widgetKey: 'text' as const }],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: 'text-1',
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(
        (
          updater: (blocks: typeof commands.blocks) => typeof commands.blocks,
        ) => {
          commands.blocks = updater(commands.blocks);
          currentData = (commands.blocks[0]?.data as EditorTextBlockData | undefined) ?? currentData;
        },
      ),
    };
    const runtime = {
      blockId: 'text-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    render(
      <EditorBlockRegistryProvider>
        <EditorCommandsProvider value={commands}>
          <TextWidget
            mode="edit"
            data={currentData}
            isSelected
            getData={() => makeData()}
            updateData={jest.fn()}
            runtime={runtime}
            input={{
              textBlockProps: {
                onSelect: jest.fn(),
              },
            }}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );

    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onChangeSelection?.({ end: 5, start: 5 });
      latestEnrichedInputProps?.onChangeHtml?.(
        '<html><p><b>Titl</b></p></html>',
      );
    });

    expect(latestEnrichedInputProps?.style).toMatchObject({
      fontSize: 30,
      fontWeight: '700',
      lineHeight: 42,
    });
    expect(currentData.heading).toBe('h1');
    expect(currentData.runs[0]?.style).toMatchObject({
      bold: true,
      fontSize: 30,
      lineHeight: 42,
    });
  });

  it('retains the native typing color in a nested input', async () => {
    const blackStyle = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#000000' };
    const reportedData: { current: {
      runs: Array<{ style: { color?: string }; text: string }>;
    } | null } = { current: null };
    const registry: { current: ReturnType<typeof useBlockRegistry> | null } = { current: null };
    const commands: EditorCommandsContextValue = {
      blocks: [],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: null,
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(),
    };
    const runtime = {
      blockId: 'nested-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    render(
      <EditorBlockRegistryProvider>
        <RegistryProbe onReady={nextRegistry => (registry.current = nextRegistry)} />
        <EditorCommandsProvider value={commands}>
          <TextWidgetInput
            blockId="nested-1"
            initialData={{
              text: 'AABB',
              style: blackStyle,
              runs: [
                { text: 'AA', style: blackStyle },
                { text: 'BB', style: { ...blackStyle, color: '#0057ff' } },
              ],
            }}
            defaultTextStyle={blackStyle}
            onParsedTextBlockChange={(_id, data) => {
              reportedData.current = data;
            }}
            runtime={runtime}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );

    await waitFor(() => expect(latestEnrichedInputProps).not.toBeNull());

    act(() => {
      latestEnrichedInputProps?.onFocus?.();
    });
    await waitFor(() => expect(registry.current?.focusedId).toBe('nested-1'));

    act(() => {
      latestEnrichedInputProps?.onChangeSelection?.({ end: 4, start: 4 });
      latestEnrichedInputProps?.onChangeHtml?.(
        '<p>AA<span style="color: #0057ff">BBx</span></p>',
      );
    });

    expect(reportedData.current?.runs.at(-1)).toMatchObject({
      style: { color: '#0057ff' },
      text: 'BBx',
    });
    expect(registry.current?.focusedData?.runs.at(-1)).toMatchObject({
      style: { color: '#0057ff' },
      text: 'BBx',
    });
  });

  it.each([
    ['<html><h1><b>Title</b></h1></html>', 30, '700'],
    ['<html><p>Custom text</p></html>', 23, '400'],
  ])(
    'projects initial native HTML %s with the owner style',
    (html, size, weight) => {
      const commands: EditorCommandsContextValue = {
        blocks: [],
        deleteSelectedBlock: jest.fn(),
        moveBlock: jest.fn(),
        focusNonTextBlock: jest.fn(),
        focusedBlockId: null,
        setFocusedBlockId: jest.fn(),
        setHasChangesTrue: jest.fn(),
        updateBlocks: jest.fn(),
      };
      render(
        <RichTextContainer widgetRegistry={createEditorWidgetRegistry()}>
          <EditorBlockRegistryProvider>
            <EditorCommandsProvider value={commands}>
              <TextWidgetInput
                blockId="initial-heading"
                initialData={{
                  ...parseEnrichedHtmlToTextBlock(
                    html,
                    DEFAULT_EDITOR_TEXT_STYLE,
                  ),
                  style: DEFAULT_EDITOR_TEXT_STYLE,
                }}
                textStyle={{
                  ...DEFAULT_EDITOR_TEXT_STYLE,
                  fontSize: 23,
                  lineHeight: 31,
                }}
              />
            </EditorCommandsProvider>
          </EditorBlockRegistryProvider>
        </RichTextContainer>,
      );
      expect(latestEnrichedInputProps?.style).toMatchObject({
        fontSize: size,
        fontWeight: weight,
      });
      expect(mockNativeMethods.focus).not.toHaveBeenCalled();
    },
  );

  it('persists nested alignment through the host document callback', async () => {
    let toolbarAlign: string | undefined;
    function ToolbarProbe() {
      toolbarAlign = useTextToolbarState({ mode: 'inline' }).selectedStyle?.align;
      return null;
    }
    const reportedAlignments: string[] = [];
    const commands: EditorCommandsContextValue = {
      blocks: [],
      deleteSelectedBlock: jest.fn(),
      moveBlock: jest.fn(),
      focusNonTextBlock: jest.fn(),
      focusedBlockId: null,
      setFocusedBlockId: jest.fn(),
      setHasChangesTrue: jest.fn(),
      updateBlocks: jest.fn(),
    };
    const runtime = {
      blockId: 'nested-1',
      createRegion: jest.fn(),
      getRegion: jest.fn(),
      widgetKey: 'text',
    } as unknown as WidgetRuntimeContext;

    const registry: { current: ReturnType<typeof useBlockRegistry> | null } = { current: null };
    render(
      <EditorBlockRegistryProvider>
        <RegistryProbe onReady={nextRegistry => (registry.current = nextRegistry)} />
        <EditorCommandsProvider value={commands}>
          <ToolbarProbe />
          <TextWidgetInput
            blockId="nested-1"
            initialData={{
              text: 'Right aligned',
              style: DEFAULT_EDITOR_TEXT_STYLE,
              runs: [
                { text: 'Right aligned', style: DEFAULT_EDITOR_TEXT_STYLE },
              ],
            }}
            onChangeTextData={(_id, data) =>
              reportedAlignments.push(data.style.align)
            }
            runtime={runtime}
          />
        </EditorCommandsProvider>
      </EditorBlockRegistryProvider>,
    );

    await waitFor(() => {
      const region = registry.current?.getRegion('nested-1');
      expect(region).toBeTruthy();
      expect(region?.commands.moveBlock).toBeUndefined();
    });

    act(() => registry.current?.setFocusedId('nested-1'));
    const off = { isActive: false, isBlocking: false, isConflicting: false };
    act(() => {
      latestEnrichedInputProps?.onChangeSelection?.({ start: 2, end: 2 });
      latestEnrichedInputProps?.onChangeState?.({
        alignment: 'left', bold: off, italic: off, underline: off,
        strikeThrough: off, subscript: off, superscript: off, link: off,
      });
    });
    expect(toolbarAlign).toBe('left');

    act(() => {
      registry.current?.getRegion('nested-1')?.setTextAlignment?.('right');
    });

    // Alignment must update without another selection event.
    expect(toolbarAlign).toBe('right');
    expect(reportedAlignments.at(-1)).toBe('right');
    expect(mockNativeMethods.setTextAlignment).toHaveBeenCalledWith('right');
  });
});
