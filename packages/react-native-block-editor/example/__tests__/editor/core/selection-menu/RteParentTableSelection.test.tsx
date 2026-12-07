/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { EditorDocument } from 'react-native-block-editor/editor/core/EditorDocument';
import {
  EditorBlockRegistryProvider,
  useBlockRegistry,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorCommandsProvider } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';

import { BlockRenderer } from '@rte-test/core/BlockRenderer';
import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import {
  RteSelectionFrame,
  RteSelectionProvider,
  useRteSelectionMenu,
} from '@rte-test/core/selection-menu/RteSelectionFrame';
import { RteSelectionSurface } from '@rte-test/core/selection-menu/RteSelectionSurface';
import { WidgetContextMenuOverlay } from '@rte-test/core/selection-menu/WidgetContextMenuOverlay';
import { fireEvent, render } from '@testing-library/react-native';

import { tableWidgetDefinition } from '@package-test/components/molecules/editor-widgets/structure/table/TableWidget';
import { createTableBlock } from '@package-test/components/molecules/editor-widgets/structure/table/tableBuilder';
import { textNodeDefinitions } from '@package-test/components/molecules/editor-widgets/text/textDefinitions';

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@package-test/hooks/useNotification', () => ({
  useNotification: () => ({ error: jest.fn() }),
}));
jest.mock('@rte-test/core/SortableBlockList', () => ({
  useSortableDrag: () => null,
}));
jest.mock('@rte-test/core/selection-menu/WidgetContextMenuOverlay', () => ({
  WidgetContextMenuOverlay: () => null,
}));

it('keeps cell focus separate from table selection and routes explicit parent Format to the table', () => {
  const widgets = createRichTextViewRegistry(undefined, [
    ...textNodeDefinitions,
    tableWidgetDefinition,
  ]);
  const block = createTableBlock({
    type: 'katana-table',
    children: [
      {
        type: 'katana-table-row',
        children: [
          {
            type: 'katana-table-cell',
            children: [
              {
                type: 'katana-paragraph',
                children: [{ type: 'extended-text', text: 'Cell A' }],
              },
            ],
          },
        ],
      },
    ],
  });
  const rootSelect = jest.fn();
  const focusReceiver = jest.fn();
  let registry: ReturnType<typeof useBlockRegistry>;
  function Format() {
    const edit = useRteSelectionMenu();
    return edit ? (
      <Text accessibilityLabel="Format" onPress={edit}>
        Format
      </Text>
    ) : null;
  }
  const [instance] = new EditorDocument([block], () => widgets).getOrder();
  function Host() {
    const currentRegistry = useBlockRegistry();
    React.useLayoutEffect(() => {
      registry = currentRegistry;
    }, [currentRegistry]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const select = (id: string, regionId?: string) => {
      rootSelect(id, regionId);
      setSelectedId(id);
      if (!regionId) focusReceiver();
      currentRegistry.setFocusedId(regionId ?? null);
    };
    return (
      <EditorCommandsProvider
        value={{
          blocks: [block],
          focusedBlockId: selectedId,
          setFocusedBlockId: setSelectedId,
          updateBlocks: jest.fn(),
          setHasChangesTrue: jest.fn(),
          deleteSelectedBlock: jest.fn(),
          moveBlock: jest.fn(),
          focusNonTextBlock: jest.fn(),
        }}
      >
        <RteSelectionProvider focusedBlockId={selectedId}>
          <RteSelectionSurface>
            <BlockRenderer
              instance={instance}
              block={block}
              isSelected={selectedId === block.id}
              onSelect={select}
            />
          </RteSelectionSurface>
          <Format />
        </RteSelectionProvider>
      </EditorCommandsProvider>
    );
  }
  const view = render(
    <RichTextContainer widgetRegistry={widgets}>
      <EditorBlockRegistryProvider widgetRegistry={widgets}>
        <Host />
      </EditorBlockRegistryProvider>
    </RichTextContainer>,
  );
  const cell = view
    .getAllByTestId(/^enriched-input-/)
    .find(input => input.props.initialContent.text.includes('Cell A'))!;
  fireEvent(cell, 'focus');
  const cellId = cell.props.testID.replace(/^enriched-input-/, '');
  expect(registry!.focusedId).toBe(cellId);
  expect(rootSelect).toHaveBeenLastCalledWith(block.id, cellId);
  expect(view.queryByTestId('rte-selection-border')).toBeNull();
  expect(view.queryByLabelText('Format')).toBeNull();
  expect(view.getByLabelText('SelectParentBlock')).toBeTruthy();
  const nativeBlur = jest.spyOn(
    registry!.getRegion(cellId)!.ref!.current!,
    'blur',
  );
  rootSelect.mockClear();

  fireEvent.press(view.getByLabelText('SelectParentBlock'));
  expect(rootSelect).toHaveBeenCalledWith(block.id, undefined);
  expect(focusReceiver).toHaveBeenCalledTimes(1);
  expect(nativeBlur).not.toHaveBeenCalled();
  expect(registry!.focusedId).toBeNull();
  expect(view.queryByLabelText('SelectParentBlock')).toBeNull();
  expect(view.getAllByTestId('rte-selection-border')).toHaveLength(1);
  const tableFrame = view.UNSAFE_getByType(RteSelectionFrame);
  expect(tableFrame.props.context.blockId).toBe(block.id);
  for (const node of view.UNSAFE_getAllByType(View)) {
    if (node.instance?.measureInWindow)
      node.instance.measureInWindow = (
        cb: (x: number, y: number, width: number, height: number) => void,
      ) => cb(10, 100, 320, 100);
  }
  fireEvent.press(view.getByLabelText('Format'));
  expect(
    view
      .UNSAFE_getByType(WidgetContextMenuOverlay)
      .props.items.map((item: { key: string }) => item.key),
  ).toEqual([
    'table-size',
    'table-distribute-spacing',
    'table-linked-columns',
    'table-fixed-column-widths',
    'table-background-color',
    'add-line',
    'delete',
  ]);
});
