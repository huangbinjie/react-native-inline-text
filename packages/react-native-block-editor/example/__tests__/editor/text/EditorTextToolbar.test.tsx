/**
 * Clear-format availability follows the selected range and controller behavior.
 * @author Bin Huang
 * @date 2026-10-10
 */
import React from 'react';
import { View } from 'react-native';
import type { BlockData } from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorBlockStyleActionsProvider } from 'react-native-block-editor/editor/core/context/EditorBlockStyleActionsContext';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { applyUniformStyleToWholeBlock } from 'react-native-block-editor/editor/core/text/text-runs';
import type { EditorTextSelectionRange } from 'react-native-block-editor/editor/edit/types';
import { Portal } from 'react-native-paper';

import * as selectionMenu from '@rte-test/core/selection-menu/RteSelectionFrame';
import { buildEditorBodyJson } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { AppIcon } from '@package-test/components/atoms/ui/AppIcon';
import { EditorTextToolbar } from '@package-test/components/molecules/editor-widgets/text/EditorTextToolbar';
import { ToolbarIconButton } from '@package-test/components/molecules/editor-widgets/text/toolbarButtons';
import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';
import { colors } from '@package-test/themes/appTheme';
import type { TextToolbarBackgroundProps } from '@package-test/components/molecules/editor-widgets/text/toolbarExtensions';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';
import { fireEvent, render, within } from '@test-harness/rteRender';

let mockFocusedData: BlockData & EditorTextBlock['data'];
let mockFocusedSelection: EditorTextSelectionRange;
let mockHasFocusedRegion = true;
let mockNativeBold: boolean | undefined;
const mockToggleTypingBold = jest.fn();
const mockDeleteInputBlock = jest.fn();
const mockDeleteEditorBlock = jest.fn();

jest.mock('@rte-test/core/selection-menu/RteSelectionFrame', () => ({
  ...jest.requireActual('@rte-test/core/selection-menu/RteSelectionFrame'),
  useRteSelectionMenu: jest.fn(),
  useRteSelectionRemoval: jest.fn(),
}));

jest.mock(
  'react-native-block-editor/editor/core/context/EditorBlockRegistryContext',
  () => ({
    useFocusedRegion: () =>
      mockHasFocusedRegion
        ? {
            id: 'text-region',
            type: 'text',
            capabilities: { formatting: true },
            clearFormatting: jest.fn(),
            toggleBold: mockToggleTypingBold,
            commands: { deleteBlock: mockDeleteInputBlock },
          }
        : null,
    useFocusedRegionData: () => ({
      focusedData: mockFocusedData,
      focusedSelection: mockFocusedSelection,
      focusedEnrichedState:
        mockNativeBold === undefined
          ? null
          : { bold: { isActive: mockNativeBold } },
    }),
  }),
);

jest.mock(
  'react-native-block-editor/editor/core/context/EditorCommandsContext',
  () => ({
    useEditorActions: () => ({ deleteSelectedBlock: mockDeleteEditorBlock }),
  }),
);

function MockToolbarBackground({
  onGlassAppearanceChange,
}: TextToolbarBackgroundProps) {
  return <View testID="toolbar-glass" {...{ onGlassAppearanceChange }} />;
}

beforeEach(() => {
  jest.mocked(selectionMenu.useRteSelectionMenu).mockReset();
  jest.mocked(selectionMenu.useRteSelectionRemoval).mockReset();
  mockHasFocusedRegion = true;
  mockNativeBold = undefined;
  mockToggleTypingBold.mockClear();
  mockDeleteInputBlock.mockClear();
  mockDeleteEditorBlock.mockClear();
  const style = { ...DEFAULT_EDITOR_TEXT_STYLE };
  mockFocusedData = {
    defaultStyle: style,
    style,
    text: 'smalllarge',
    runs: [
      { text: 'small', style },
      { text: 'large', style: { ...style, fontSize: 25 } },
    ],
  };
  mockFocusedSelection = { start: 10, end: 10 };
});

afterEach(() => jest.restoreAllMocks());

it('updates icon contrast as the native glass changes appearance', () => {
  const view = render(
    <EditorTextToolbar mode="inline" ToolbarBackground={MockToolbarBackground} />,
  );
  const glass = view.getByTestId('toolbar-glass');
  const boldColor = () =>
    within(view.getByLabelText('Bold')).UNSAFE_getByType(AppIcon).props.color;

  expect(boldColor()).toBe(colors.shades[900]);
  fireEvent(glass, 'glassAppearanceChange', { nativeEvent: { isDark: true } });
  expect(boldColor()).toBe(colors.white.a100);
  fireEvent(glass, 'glassAppearanceChange', { nativeEvent: { isDark: false } });
  expect(boldColor()).toBe(colors.shades[900]);
});

it('deletes the selected widget through its own action even while a text input is focused', () => {
  const remove = jest.fn(() => true);
  jest.spyOn(selectionMenu, 'useRteSelectionMenu').mockReturnValue(jest.fn());
  jest
    .spyOn(selectionMenu, 'useRteSelectionRemoval')
    .mockReturnValue({ canRemove: true, remove });
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Bold')).toBeDisabled();
  expect(view.getByLabelText('Delete block')).toBeEnabled();
  fireEvent.press(view.getByLabelText('Delete block'));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(mockDeleteInputBlock).not.toHaveBeenCalled();
  expect(mockDeleteEditorBlock).not.toHaveBeenCalled();
});

it('keeps protected blocks disabled without deleting a different focused block', () => {
  const remove = jest.fn(() => false);
  jest
    .spyOn(selectionMenu, 'useRteSelectionRemoval')
    .mockReturnValue({ canRemove: false, remove });
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Delete block')).toBeDisabled();
  fireEvent.press(view.getByLabelText('Delete block'));
  expect(remove).not.toHaveBeenCalled();
  expect(mockDeleteInputBlock).not.toHaveBeenCalled();
  expect(mockDeleteEditorBlock).not.toHaveBeenCalled();
});

it('deletes text through the focused input document instead of the root document', () => {
  const view = render(<EditorTextToolbar mode="inline" />);
  fireEvent.press(view.getByLabelText('Delete block'));
  expect(mockDeleteInputBlock).toHaveBeenCalledWith('text-region');
  expect(mockDeleteEditorBlock).not.toHaveBeenCalled();
});

it('keeps the delete callback stable while dispatching to the latest selected target', () => {
  const removePrevious = jest.fn(() => true);
  const removeCurrent = jest.fn(() => true);
  const spy = jest
    .spyOn(selectionMenu, 'useRteSelectionRemoval')
    .mockReturnValue({
      canRemove: true,
      remove: removePrevious,
    });
  const view = render(<EditorTextToolbar mode="inline" />);
  const button = view
    .UNSAFE_getAllByType(ToolbarIconButton)
    .find(node => node.props.accessibilityLabel === 'Delete block')!;
  const onDelete = button.props.onPress;
  spy.mockReturnValue({ canRemove: true, remove: removeCurrent });
  view.rerender(<EditorTextToolbar mode="inline" />);
  expect(button.props.onPress).toBe(onDelete);
  fireEvent.press(view.getByLabelText('Delete block'));
  expect(removeCurrent).toHaveBeenCalledTimes(1);
  expect(removePrevious).not.toHaveBeenCalled();
});

it('deletes the editor selection when no input or widget action is focused', () => {
  mockHasFocusedRegion = false;
  const view = render(
    <EditorTextToolbar mode="inline" onInsertBlock={jest.fn()} />,
  );
  fireEvent.press(view.getByLabelText('Delete block'));
  expect(mockDeleteEditorBlock).toHaveBeenCalledTimes(1);
});

it('uses Menu for a widget and restores Format for text', () => {
  const data = mockFocusedData;
  mockFocusedData = null as never;
  const edit = jest.fn();
  const typography = jest.fn();
  const spy = jest
    .spyOn(selectionMenu, 'useRteSelectionMenu')
    .mockReturnValue(edit);
  const view = render(
    <Portal.Host>
      <EditorTextToolbar
        mode="accessory"
        visible
        onEditTypography={typography}
      />
    </Portal.Host>,
  );
  expect(view.getByLabelText('Menu')).toBeEnabled();
  fireEvent.press(view.getByLabelText('Menu'));
  expect(edit).toHaveBeenCalledTimes(1);
  expect(typography).not.toHaveBeenCalled();
  expect(view.queryByLabelText('Edit')).toBeNull();
  expect(view.getByLabelText('Delete block')).toBeEnabled();
  view.rerender(
    <Portal.Host>
      <EditorTextToolbar
        mode="accessory"
        visible={false}
        onEditTypography={typography}
      />
    </Portal.Host>,
  );
  expect(view.queryByLabelText('Menu')).toBeNull();
  mockFocusedData = data;
  view.rerender(
    <EditorTextToolbar mode="inline" onEditTypography={typography} />,
  );
  fireEvent.press(view.getByLabelText('Menu'));
  expect(edit).toHaveBeenCalledTimes(2);
  expect(view.getByLabelText('Bold')).toBeDisabled();
  expect(typography).not.toHaveBeenCalled();
  spy.mockRestore();
  view.rerender(
    <EditorTextToolbar mode="inline" onEditTypography={typography} />,
  );
  fireEvent.press(view.getByLabelText('Format'));
  expect(typography).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText('Bold')).toBeEnabled();
  expect(view.getByLabelText('Delete block')).toBeTruthy();
});

it('enables collapsed Clear formatting for custom run sizes', () => {
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('moves the selected block from the toolbar and disables document boundaries', () => {
  const onMoveBlock = jest.fn();
  const view = render(
    <EditorTextToolbar
      mode="inline"
      onMoveBlock={onMoveBlock}
      canMoveBlockUp={false}
      canMoveBlockDown
    />,
  );
  expect(view.getByLabelText('Move block up')).toBeDisabled();
  fireEvent.press(view.getByLabelText('Move block up'));
  expect(onMoveBlock).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText('Move block down'));
  expect(onMoveBlock).toHaveBeenLastCalledWith(1);

  view.rerender(
    <EditorTextToolbar
      mode="inline"
      onMoveBlock={onMoveBlock}
      canMoveBlockUp
      canMoveBlockDown={false}
    />,
  );
  expect(view.getByLabelText('Move block down')).toBeDisabled();
  fireEvent.press(view.getByLabelText('Move block up'));
  expect(onMoveBlock).toHaveBeenLastCalledWith(-1);
});

it('omits movement controls without a document-level action and retains formatting', () => {
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.queryByLabelText('Move block up')).toBeNull();
  expect(view.queryByLabelText('Move block down')).toBeNull();
  expect(view.getByLabelText('Bold')).toBeEnabled();
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('enables Clear formatting for a selected custom-sized run', () => {
  mockFocusedSelection = { start: 5, end: 10 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('enables collapsed clearing for block font and line-height choices', () => {
  mockFocusedData.style = {
    ...DEFAULT_EDITOR_TEXT_STYLE,
    fontFamily: 'Impact',
    fontSize: 25,
    lineHeight: 40,
    size: 'lg',
  };
  mockFocusedData.runs = [
    { text: mockFocusedData.text, style: mockFocusedData.style },
  ];
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('enables collapsed clearing for a heading even when runs have no inline BIUS', () => {
  mockFocusedData.heading = 'h1';
  mockFocusedData.runs = [
    { text: mockFocusedData.text, style: DEFAULT_EDITOR_TEXT_STYLE },
  ];
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('enables range clearing for a line-height difference alone', () => {
  mockFocusedData.runs = [
    {
      text: mockFocusedData.text,
      style: { ...DEFAULT_EDITOR_TEXT_STYLE, lineHeight: 40 },
    },
  ];
  mockFocusedSelection = { start: 0, end: 5 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('keeps collapsed Clear formatting available for remaining bold runs', () => {
  mockFocusedData.runs[0].style = {
    ...DEFAULT_EDITOR_TEXT_STYLE,
    bold: true,
  };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it.each(['', 'G'])(
  'reflects typing bold around a protected token with prefix %j',
  prefix => {
    const style = DEFAULT_EDITOR_TEXT_STYLE;
    mockFocusedData = {
      defaultStyle: style,
      style,
      text: `${prefix}[Shop name]`,
      runs: [
        ...(prefix ? [{ text: prefix, style }] : []),
        {
          text: '[Shop name]',
          protectedToken: 'shop_name',
          style: { ...style, bold: true },
        },
      ],
    };
    const caret = mockFocusedData.text.length;
    mockFocusedSelection = { start: prefix.length, end: prefix.length };
    const ui = <EditorTextToolbar mode="inline" />;
    const view = render(ui);
    expect(view.getByLabelText('Bold')).not.toHaveStyle({
      borderColor: colors.blue[500],
    });

    mockFocusedSelection = { start: caret, end: caret };
    view.rerender(<EditorTextToolbar mode="inline" />);
    expect(view.getByLabelText('Bold')).toHaveStyle({
      borderColor: colors.blue[500],
    });
    mockNativeBold = false;
    view.rerender(<EditorTextToolbar mode="inline" />);
    expect(view.getByLabelText('Bold')).not.toHaveStyle({
      borderColor: colors.blue[500],
    });
  },
);

it('shows the preceding bold text while keeping block and selection actions separate', () => {
  const style = DEFAULT_EDITOR_TEXT_STYLE;
  const applyBlockBold = jest.fn();
  mockFocusedData = {
    style,
    defaultStyle: style,
    text: 'Best,ghh!',
    runs: [
      { text: 'Best,', style },
      { text: 'ghh', style: { ...style, bold: true } },
      { text: '!', style },
    ],
  };
  const ui = () => (
    <EditorBlockStyleActionsProvider
      value={{
        toggleBlockBold: applyBlockBold,
        toggleBlockItalic: jest.fn(),
        toggleBlockUnderline: jest.fn(),
        toggleBlockStrikethrough: jest.fn(),
        openBlockColorDrawer: jest.fn(),
      }}
    >
      <EditorTextToolbar mode="inline" />
    </EditorBlockStyleActionsProvider>
  );
  mockFocusedSelection = { start: 8, end: 8 };
  const view = render(ui());
  expect(view.getByLabelText('Bold')).toHaveStyle({
    borderColor: colors.blue[500],
  });
  fireEvent.press(view.getByLabelText('Bold'));
  expect(applyBlockBold).toHaveBeenCalledTimes(1);
  expect(mockToggleTypingBold).not.toHaveBeenCalled();

  mockFocusedSelection = { start: 5, end: 8 };
  view.rerender(ui());
  fireEvent.press(view.getByLabelText('Bold'));
  expect(mockToggleTypingBold).toHaveBeenCalledTimes(1);
  expect(applyBlockBold).toHaveBeenCalledTimes(1);
});

it('keeps B highlighted after pressing I on a bold linked line', () => {
  const text = '合作原则:';
  mockFocusedData = {
    defaultStyle: DEFAULT_EDITOR_TEXT_STYLE,
    style: { ...DEFAULT_EDITOR_TEXT_STYLE },
    text,
    runs: [
      {
        text,
        link: { text, url: 'https://example.com' },
        style: { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true },
      },
    ],
  };
  mockFocusedSelection = { start: text.length, end: text.length };
  const actions = {
    toggleBlockBold: jest.fn(),
    toggleBlockItalic: () => {
      const block: EditorTextBlock = {
        id: 'cell',
        widgetKey: 'text',
        data: mockFocusedData,
      };
      mockFocusedData = {
        ...applyUniformStyleToWholeBlock(
          block,
          current => ({ ...current, italic: true }),
          { italic: true },
        ).data,
        defaultStyle: DEFAULT_EDITOR_TEXT_STYLE,
      };
    },
    toggleBlockUnderline: jest.fn(),
    toggleBlockStrikethrough: jest.fn(),
    openBlockColorDrawer: jest.fn(),
  };
  const ui = () => (
    <EditorBlockStyleActionsProvider value={actions}>
      <EditorTextToolbar mode="inline" />
    </EditorBlockStyleActionsProvider>
  );
  const view = render(ui());
  expect(view.getByLabelText('Bold')).toHaveStyle({
    borderColor: colors.blue[500],
  });
  fireEvent.press(view.getByLabelText('Italic'));
  view.rerender(ui());
  expect(view.getByLabelText('Bold')).toHaveStyle({
    borderColor: colors.blue[500],
  });
  expect(view.getByLabelText('Italic')).toHaveStyle({
    borderColor: colors.blue[500],
  });
});

it('enables range clearing when bold is inherited from the block baseline', () => {
  mockFocusedData.style = { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true };
  mockFocusedData.runs = [
    { text: mockFocusedData.text, style: mockFocusedData.style },
  ];
  mockFocusedSelection = { start: 0, end: 5 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it.each(['#000', '#000000', '#000000ff'])(
  'disables range clearing for equivalent default black %s',
  color => {
    mockFocusedData.runs = [
      {
        text: mockFocusedData.text,
        style: { ...DEFAULT_EDITOR_TEXT_STYLE, color },
      },
    ];
    mockFocusedSelection = { start: 0, end: 5 };
    const view = render(<EditorTextToolbar mode="inline" />);
    expect(view.getByLabelText('Clear formatting')).toBeDisabled();
  },
);

it('disables range clearing for a color inherited from the block baseline', () => {
  mockFocusedData.style = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#141414' };
  mockFocusedData.runs = [
    { text: mockFocusedData.text, style: mockFocusedData.style },
  ];
  mockFocusedSelection = { start: 0, end: 5 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeDisabled();
});

it('enables range clearing for an explicit non-default color', () => {
  mockFocusedData.runs = [
    {
      text: mockFocusedData.text,
      style: { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#FF0000' },
    },
  ];
  mockFocusedSelection = { start: 0, end: 5 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeEnabled();
});

it('disables collapsed clearing after all runs are cleared despite an older bold baseline', () => {
  mockFocusedData.style = { ...DEFAULT_EDITOR_TEXT_STYLE, bold: true };
  mockFocusedData.appliedInlineStyle = undefined;
  mockFocusedData.runs = [
    { text: mockFocusedData.text, style: DEFAULT_EDITOR_TEXT_STYLE },
  ];
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeDisabled();
});

it('keeps collapsed Clear formatting disabled after saving and reloading default Body typography', () => {
  const data = {
    style: DEFAULT_EDITOR_TEXT_STYLE,
    text: 'Body',
    heading: null,
    runs: [{ text: 'Body', style: DEFAULT_EDITOR_TEXT_STYLE }],
  };
  const saved = buildEditorBodyJson(
    [{ id: 'body', widgetKey: 'text', dirty: true, data }],
    createEditorWidgetRegistry(),
  );
  const restored = createEditorBlocksFromBodyJson(
    saved,
    null,
    createEditorWidgetRegistry(),
  )[0] as EditorTextBlock;
  mockFocusedData = { ...restored.data, defaultStyle: restored.data.style };
  mockFocusedSelection = { start: 4, end: 4 };
  const view = render(<EditorTextToolbar mode="inline" />);
  expect(view.getByLabelText('Clear formatting')).toBeDisabled();
});
