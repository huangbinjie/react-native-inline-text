import type {
  BlockData as RunsBlockData,
  EditorBlockRegistryActions,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditableTextRegionController } from 'react-native-block-editor/editor/core/runtime/EditableTextRegionController';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextInputHandle } from 'react-native-block-editor/editor/core/text/inlineTextInputTypes';
import { isWholeBlockInlineStyleActive } from 'react-native-block-editor/editor/core/text/text-runs';
import type { EditorTextStyle } from 'react-native-block-editor/editor/edit/types';

import { buildEditorBodyJson } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import type {
  EditorTextBlock,
  EditorTextBlockData,
} from '@package-test/components/molecules/editor-widgets/text/types';

import { createEditorWidgetRegistry } from '../../../../jest/rteRegistry';

type BlockData = RunsBlockData & EditorTextBlockData;

function createBlockData(style: EditorTextStyle): BlockData {
  const data: EditorTextBlockData = {
    runs: [
      {
        link: null,
        style: { ...style },
        text: 'Right aligned',
      },
    ],
    style: { ...style },
    text: 'Right aligned',
  };

  return {
    ...data,
    defaultStyle: { ...style },
    heading: null,
    blockQuote: false,
    listType: null,
  };
}

function createRegistry() {
  return {
    focusedId: 'block-1',
    subscribeFocus: jest.fn(() => () => {}),
    getRegion: jest.fn(),
    pushData: jest.fn(),
    pushEnrichedState: jest.fn(),
    pushSelection: jest.fn(),
    register: jest.fn(),
    setFocusedId: jest.fn(),
    unregister: jest.fn(),
    widgetRegistry: createEditorWidgetRegistry(),
  } as unknown as EditorBlockRegistryActions;
}

describe('EditableTextRegionController alignment', () => {
  it('keeps the registry data in sync when toolbar alignment changes native text', () => {
    const initialStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      align: 'left' as const,
    };
    let currentData = createBlockData(initialStyle);
    const input = {
      setTextAlignment: jest.fn(),
    } as unknown as EditorTextInputHandle;
    const registry = createRegistry();
    const strategy = {
      commands: {
        deleteBlock: jest.fn(),
        moveBlock: jest.fn(),
      },
      getData: () => currentData,
      onBlur: jest.fn(),
      onFocus: jest.fn(),
      onPersist: (patch: Partial<BlockData>) => {
        currentData = { ...currentData, ...patch };
      },
    };
    const controller = new EditableTextRegionController({
      blockId: 'block-1',
      capabilities: {
        formatting: true,
        indent: true,
        insertBlock: true,
      },
      defaultTextStyle: initialStyle,
      externalInputRef: { current: input },
      registry,
      strategy,
    });

    controller.attach();
    controller.setTextAlignment('right');

    expect(input.setTextAlignment).toHaveBeenCalledWith('right');
    expect(currentData.style.align).toBe('right');
    expect(registry.pushData).toHaveBeenCalledWith(
      'block-1',
      expect.objectContaining({
        style: expect.objectContaining({ align: 'right' }),
      }),
      controller,
    );
  });
});

describe('EditableTextRegionController indent', () => {
  it('delegates list indent to the editor structural handler', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE };
    const onIndent = jest.fn();
    const currentData: BlockData = {
      ...createBlockData(style),
      listLevel: 0,
      listType: 'bullet',
      runs: [],
      text: '',
    };
    const input = {
      setSelection: jest.fn(),
      replaceDocument: jest.fn(),
    } as unknown as EditorTextInputHandle;
    const strategy = {
      commands: {
        deleteBlock: jest.fn(),
        moveBlock: jest.fn(),
      },
      getData: () => currentData,
      onBlur: jest.fn(),
      onFocus: jest.fn(),
      onIndent,
      onPersist: jest.fn(),
    };
    const controller = new EditableTextRegionController({
      blockId: 'block-1',
      capabilities: {
        formatting: true,
        indent: true,
        insertBlock: true,
      },
      defaultTextStyle: style,
      externalInputRef: { current: input },
      registry: createRegistry(),
      strategy,
    });

    controller.attach();
    controller.indent(1);

    expect(onIndent).toHaveBeenCalledWith(1);
    expect(input.replaceDocument).not.toHaveBeenCalled();
  });

  it('updates indent metadata without rewriting the text or caret', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE };
    let currentData: BlockData = createBlockData(style);
    const setSelection = jest.fn();
    const replaceDocument = jest.fn();
    const input = {
      setSelection,
      replaceDocument,
    } as unknown as EditorTextInputHandle;
    const strategy = {
      commands: {
        deleteBlock: jest.fn(),
        moveBlock: jest.fn(),
      },
      getData: () => currentData,
      onBlur: jest.fn(),
      onFocus: jest.fn(),
      onPersist: (patch: Partial<BlockData>) => {
        currentData = { ...currentData, ...patch };
      },
    };
    const controller = new EditableTextRegionController({
      blockId: 'block-1',
      capabilities: {
        formatting: true,
        indent: true,
        insertBlock: true,
      },
      defaultTextStyle: style,
      externalInputRef: { current: input },
      registry: createRegistry(),
      strategy,
    });

    controller.attach();
    controller.handleChangeSelection('block-1', { end: 3, start: 3 });
    controller.indent(1);

    expect(controller.getData().sourceNode?.indent).toBe(1);
    expect(controller.getSelection()).toEqual({ start: 3, end: 3 });
    expect(replaceDocument).not.toHaveBeenCalled();
    expect(setSelection).not.toHaveBeenCalled();
  });
});

describe('EditableTextRegionController clear formatting', () => {
  function createControllerForClearFormatting(
    style: EditorTextStyle,
    text = 'Formatted text',
    protectedToken?: string,
    initialData: Partial<BlockData> = {},
  ) {
    let currentData: BlockData = {
      ...createBlockData(style),
      runs: [
        {
          link: protectedToken ? null : { text, url: 'https://example.com' },
          protectedToken,
          style,
          text,
        },
      ],
      text,
      ...initialData,
    };
    const setSelection = jest.fn();
    const replaceDocument = jest.fn();
    const onPersist = jest.fn((patch: Partial<BlockData>) => {
      currentData = { ...currentData, ...patch };
    });
    const input = {
      setSelection,
      replaceDocument,
    } as unknown as EditorTextInputHandle;
    const strategy = {
      commands: {
        deleteBlock: jest.fn(),
        moveBlock: jest.fn(),
      },
      getData: () => currentData,
      onBlur: jest.fn(),
      onFocus: jest.fn(),
      onPersist,
    };
    const controller = new EditableTextRegionController({
      blockId: 'block-1',
      capabilities: {
        formatting: true,
        indent: true,
        insertBlock: true,
      },
      defaultTextStyle: style,
      externalInputRef: { current: input },
      registry: createRegistry(),
      strategy,
    });

    controller.attach();
    return {
      controller,
      currentData: () => currentData,
      input,
      onPersist,
      setSelection,
      replaceDocument,
    };
  }

  it('restores the caret at the selected range end after replaceDocument', () => {
    const style = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
    };
    const { controller, onPersist, setSelection, replaceDocument } =
      createControllerForClearFormatting(style);
    controller.handleChangeSelection('block-1', { end: 9, start: 3 });

    controller.clearFormatting();

    expect(setSelection).toHaveBeenLastCalledWith({ start: 9, end: 9 });
    expect(replaceDocument).toHaveBeenCalledTimes(1);
    expect(onPersist).toHaveBeenCalledTimes(1);
    expect(replaceDocument.mock.invocationCallOrder[0]).toBeLessThan(
      setSelection.mock.invocationCallOrder[0],
    );
  });

  it('clears only the selected run and preserves other sizes in state and native HTML', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE };
    const { controller, currentData, replaceDocument } =
      createControllerForClearFormatting(style, 'smalllargeend', undefined, {
        runs: [
          { text: 'small', style: { ...style, bold: true, fontSize: 18 } },
          { text: 'large', style: { ...style, fontSize: 25 } },
          { text: 'end', style },
        ],
      });
    controller.handleChangeSelection('block-1', { start: 0, end: 5 });

    controller.clearFormatting();

    expect(currentData().runs.map(run => run.style.fontSize)).toEqual([
      style.fontSize,
      25,
      style.fontSize,
    ]);
    const parsedNative = replaceDocument.mock
      .calls[0][0] as EditorTextBlockData;
    expect(parsedNative.runs.map(run => run.style.fontSize)).toEqual([
      style.fontSize,
      25,
      style.fontSize,
    ]);
    expect(currentData().runs[0].style.bold).toBe(false);
  });

  it('invalidates whole-block BIUS metadata when a range is cleared', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true };
    const { controller, currentData } = createControllerForClearFormatting(
      style,
      'Formatted text',
      undefined,
      {
        appliedInlineStyle: { bold: true },
      },
    );
    controller.handleChangeSelection('block-1', { start: 0, end: 9 });

    controller.clearFormatting();

    expect(
      isWholeBlockInlineStyleActive(
        currentData().runs,
        currentData().text.length,
        currentData().style,
        currentData().appliedInlineStyle,
        'bold',
      ),
    ).toBe(false);
    expect(currentData().runs.map(run => [run.text, run.style.bold])).toEqual([
      ['Formatted', false],
      [' text', true],
    ]);
  });

  it('clears body baseline BIUS and color when the selected range covers the whole text', () => {
    const style = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      italic: true,
      color: '#FF0000',
      fontFamily: 'Impact',
      fontSize: 25,
      lineHeight: 40,
    };
    const { controller, currentData, onPersist } =
      createControllerForClearFormatting(style);
    controller.handleChangeSelection('block-1', {
      start: 0,
      end: currentData().text.length,
    });

    controller.clearFormatting();

    expect(currentData().style).toEqual({
      ...style,
      bold: false,
      italic: false,
      color: undefined,
      underline: false,
      strikethrough: false,
    });
    expect(onPersist).toHaveBeenCalledTimes(1);
  });

  it('preserves the heading baseline when clearing a whole-text range', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true, fontSize: 31 };
    const { controller, currentData } = createControllerForClearFormatting(
      style,
      'Title',
      undefined,
      { heading: 'h1' },
    );
    controller.handleChangeSelection('block-1', { start: 0, end: 5 });

    controller.clearFormatting();

    expect(currentData().heading).toBe('h1');
    expect(currentData().style).toEqual(style);
  });

  it('keeps the effective native heading style when range clearing uses a Body data baseline', () => {
    const style = { ...DEFAULT_EDITOR_TEXT_STYLE };
    const { controller } = createControllerForClearFormatting(
      style,
      'Title',
      undefined,
      { heading: 'h1' },
    );
    const effectiveHeadingStyle = {
      ...style,
      bold: true,
      fontSize: 30,
      lineHeight: 42,
    };
    controller.setInputTextStyle(effectiveHeadingStyle);
    controller.handleChangeSelection('block-1', { start: 0, end: 5 });

    controller.clearFormatting();

    expect(controller.getInputTextStyle()).toEqual(effectiveHeadingStyle);
  });

  it('clears the whole block while preserving a collapsed caret position', () => {
    const style = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      italic: true,
    };
    const { controller, currentData, onPersist, setSelection } =
      createControllerForClearFormatting(style);
    controller.handleChangeSelection('block-1', { end: 5, start: 5 });

    controller.clearFormatting();

    expect(currentData().style).toEqual(DEFAULT_EDITOR_TEXT_STYLE);
    expect(currentData().runs[0]?.style).toEqual(DEFAULT_EDITOR_TEXT_STYLE);
    expect(currentData().runs[0]?.link).toBeNull();
    expect(onPersist).toHaveBeenCalledTimes(1);
    expect(setSelection).toHaveBeenLastCalledWith({ start: 5, end: 5 });
  });

  it('resets imported typography at a collapsed caret and keeps it cleared after save and reload', () => {
    const style = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      align: 'center' as const,
      fontFamily: 'Impact',
      fontSize: 25,
      lineHeight: 40,
    };
    const { controller, currentData, onPersist, replaceDocument } =
      createControllerForClearFormatting(style);
    controller.handleChangeSelection('block-1', { start: 5, end: 5 });

    controller.clearFormatting();

    const expectedStyle = { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'center' };
    expect(currentData().style).toEqual(expectedStyle);
    expect(currentData().runs[0].style).toEqual(expectedStyle);
    expect(controller.getInputTextStyle()).toEqual(expectedStyle);
    expect(onPersist).toHaveBeenCalledTimes(1);
    expect(replaceDocument.mock.calls[0][0].style.fontSize).toBe(14);
    const saved = buildEditorBodyJson(
      [{ id: 'block-1', widgetKey: 'text', dirty: true, data: currentData() }],
      createEditorWidgetRegistry(),
    );
    const restored = createEditorBlocksFromBodyJson(
      saved,
      null,
      createEditorWidgetRegistry(),
    )[0] as EditorTextBlock;
    expect(restored.data.heading).toBeNull();
    expect(restored.data.runs[0].style).toMatchObject({
      fontFamily: 'system',
      fontSize: 14,
      bold: false,
      italic: false,
    });
  });

  it('turns a collapsed heading into Body and does not restore the preset after save and reload', () => {
    const imported = createEditorBlocksFromBodyJson(
      JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'extended-heading',
              tag: 'h1',
              children: [{ type: 'extended-text', text: 'Title', format: 1 }],
            },
          ],
        },
      }),
      null,
      createEditorWidgetRegistry(),
    )[0] as EditorTextBlock;
    const { controller, currentData, replaceDocument, onPersist } =
      createControllerForClearFormatting(
        imported.data.style,
        imported.data.text,
        undefined,
        imported.data,
      );
    controller.handleChangeSelection('block-1', { start: 2, end: 2 });

    controller.clearFormatting();

    expect(currentData().heading).toBeNull();
    expect(currentData().sourceNode?.type).toBe('katana-paragraph');
    expect(currentData().sourceNode?.tag).toBeUndefined();
    expect(controller.getInputTextStyle()).toEqual(DEFAULT_EDITOR_TEXT_STYLE);
    expect(onPersist).toHaveBeenCalledWith(
      expect.objectContaining({
        heading: null,
        sourceNode: expect.objectContaining({ type: 'katana-paragraph' }),
      }),
    );
    expect(replaceDocument.mock.calls[0][0].heading).toBeNull();
    const saved = buildEditorBodyJson(
      [{ ...imported, dirty: true, data: currentData() }],
      createEditorWidgetRegistry(),
    );
    const restored = createEditorBlocksFromBodyJson(
      saved,
      null,
      createEditorWidgetRegistry(),
    )[0] as EditorTextBlock;
    expect(restored.data.heading).toBeNull();
    expect(restored.data.runs[0].style).toMatchObject({
      fontSize: 14,
      bold: false,
    });
  });

  it.each([
    { listType: 'bullet' as const, listLevel: 1 },
    { blockQuote: true },
  ])(
    'retains structural flags %j while resetting collapsed character styles',
    structuralData => {
      const style = { ...DEFAULT_EDITOR_TEXT_STYLE, fontSize: 25 };
      const { controller, currentData } = createControllerForClearFormatting(
        style,
        'List text',
        undefined,
        structuralData,
      );
      controller.handleChangeSelection('block-1', { start: 2, end: 2 });

      controller.clearFormatting();

      expect(currentData()).toMatchObject({
        ...structuralData,
        style: DEFAULT_EDITOR_TEXT_STYLE,
      });
    },
  );

  it('resets an empty collapsed paragraph typing style as well', () => {
    const { controller, currentData } = createControllerForClearFormatting(
      { ...DEFAULT_EDITOR_TEXT_STYLE, fontSize: 25, fontFamily: 'Impact' },
      '',
      undefined,
      { runs: [] },
    );
    controller.handleChangeSelection('block-1', { start: 0, end: 0 });

    controller.clearFormatting();

    expect(currentData().style).toEqual(DEFAULT_EDITOR_TEXT_STYLE);
    expect(controller.getInputTextStyle()).toEqual(DEFAULT_EDITOR_TEXT_STYLE);
  });

  it('does not add bold to an unformatted protected variable when clearing formatting', () => {
    const { controller, currentData } = createControllerForClearFormatting(
      DEFAULT_EDITOR_TEXT_STYLE,
      '[First name]',
      'first_name',
    );
    controller.handleChangeSelection('block-1', { end: 12, start: 12 });

    controller.clearFormatting();

    expect(currentData().runs[0]).toMatchObject({
      protectedToken: 'first_name',
      style: { bold: false },
    });
  });

  it('clears bold from a protected variable without removing the variable', () => {
    const { controller, currentData } = createControllerForClearFormatting(
      { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true },
      '[Shop name]',
      'shop_name',
    );
    controller.handleChangeSelection('block-1', { end: 11, start: 11 });

    controller.clearFormatting();

    expect(currentData().runs[0]).toMatchObject({
      protectedToken: 'shop_name',
      style: { bold: false },
      text: '[Shop name]',
    });
  });
});
