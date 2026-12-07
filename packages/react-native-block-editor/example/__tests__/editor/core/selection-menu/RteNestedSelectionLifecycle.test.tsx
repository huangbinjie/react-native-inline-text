/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { useLayoutEffect, useState } from 'react';
import { Text } from 'react-native';
import { EditorBlockContent } from 'react-native-block-editor/editor/core/EditorBlockContent';
import { EditorDocument } from 'react-native-block-editor/editor/core/EditorDocument';
import {
  EditorBlockRegistryProvider,
  useBlockRegistry,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorCommandsProvider } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import { useRteHost } from 'react-native-block-editor/editor/core/context/RteHostContext';
import { useRteWidget } from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import type { RichTextNode } from 'react-native-block-editor/editor/types';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';

import { BlockRenderer } from '@rte-test/core/BlockRenderer';
import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { RteSelectionProvider } from '@rte-test/core/selection-menu/RteSelectionFrame';
import { RteSelectionSurface } from '@rte-test/core/selection-menu/RteSelectionSurface';
import { convertNodeToEditorBlocks } from '@rte-test/serialization/deserialization';
import { fireEvent, render } from '@testing-library/react-native';

import { collapsibleWidgetDefinition } from '@package-test/components/molecules/editor-widgets/structure/collapsible/CollapsibleWidget';
import { columnsWidgetDefinition } from '@package-test/components/molecules/editor-widgets/structure/columns/LayoutWidget';
import { tabsWidgetDefinition } from '@package-test/components/molecules/editor-widgets/structure/tab/TabsWidget';
import {
  createTabsNode,
  getTabParts,
} from '@package-test/components/molecules/editor-widgets/structure/tab/tabEditing';
import { tableWidgetDefinition } from '@package-test/components/molecules/editor-widgets/structure/table/TableWidget';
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

const paragraph: RichTextNode = {
  type: 'katana-paragraph',
  children: [{ type: 'extended-text', text: 'Retained child' }],
};
const tabs = createTabsNode();
getTabParts(tabs).panels[0].children = [paragraph];
const cases: [string, RichTextNode][] = [
  [
    'columns',
    {
      type: 'layout-container',
      templateColumns: '1fr 1fr',
      children: [
        { type: 'layout-item', children: [paragraph] },
        { type: 'layout-item', children: [paragraph] },
      ],
    },
  ],
  ['tabs', tabs],
  [
    'collapsible',
    {
      type: 'collapsible-container',
      open: true,
      children: [
        { type: 'collapsible-title', children: [paragraph] },
        { type: 'collapsible-content', children: [paragraph] },
      ],
    },
  ],
  [
    'table',
    {
      type: 'katana-table',
      children: [
        {
          type: 'katana-table-row',
          children: [{ type: 'katana-table-cell', children: [paragraph] }],
        },
      ],
    },
  ],
];

it.each(cases)(
  '%s retains native input, runtime and measured width when selecting parent and switching away',
  (_name, source) => {
    const mounts = jest.fn();
    const unmounts = jest.fn();
    const observed = new Map<string, { runtime: unknown; width: number }>();
    const textDefinition = textNodeDefinitions.find(
      definition => definition.key === 'text',
    )!;
    const NativeText = textDefinition.component! as React.ComponentType<
      React.ComponentProps<
        typeof textDefinition.component & React.ComponentType
      >
    >;
    function TrackedText(props: React.ComponentProps<typeof NativeText>) {
      const { currentBlock } = useRteWidget();
      const { contentWidth } = useRteHost();
      const id = currentBlock!.id;
      observed.set(id, { runtime: currentBlock, width: contentWidth });
      useLayoutEffect(() => {
        mounts(id);
        return () => unmounts(id);
      }, [id]);
      return <NativeText {...props} />;
    }
    const widgets = createRichTextViewRegistry(undefined, [
      ...textNodeDefinitions.map(definition =>
        definition.key === 'text'
          ? { ...definition, component: TrackedText }
          : definition,
      ),
      columnsWidgetDefinition,
      tabsWidgetDefinition,
      collapsibleWidgetDefinition,
      tableWidgetDefinition,
    ]);
    const block = convertNodeToEditorBlocks(source, widgets)[0];
    const select = jest.fn();
    const [instance] = new EditorDocument([block], () => widgets).getOrder();
    function Host() {
      const registry = useBlockRegistry();
      const [selectedId, setSelectedId] = useState<string | null>(null);
      const onSelect = (id: string, regionId?: string) => {
        select(id, regionId);
        setSelectedId(id);
        registry.setFocusedId(regionId ?? null);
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
                onSelect={onSelect}
              />
              <Text onPress={() => onSelect('other-root')}>
                Select other root
              </Text>
            </RteSelectionSurface>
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
    const contents = view.UNSAFE_getAllByType(EditorBlockContent);
    for (const content of contents) {
      fireEvent(
        view.getByTestId(content.props.id, { includeHiddenElements: true }),
        'layout',
        {
          nativeEvent: { layout: { x: 0, y: 0, width: 137, height: 60 } },
        },
      );
    }
    const inputs = view.getAllByTestId(/^enriched-input-/, {
      includeHiddenElements: true,
    });
    const initial = new Map(observed);
    const mountCount = mounts.mock.calls.length;
    const input = inputs.find(node =>
      node.props.initialContent.text.includes('Retained child'),
    )!;
    const inputId = input.props.testID.replace(/^enriched-input-/, '');
    expect(initial.get(inputId)?.width).toBe(137);

    for (let cycle = 0; cycle < 2; cycle++) {
      fireEvent(input, 'focus');
      expect(select).toHaveBeenLastCalledWith(block.id, inputId);
      fireEvent.press(view.getByLabelText('SelectParentBlock'));
      expect(select).toHaveBeenLastCalledWith(block.id, undefined);
      fireEvent.press(view.getByText('Select other root'));
      expect(select).toHaveBeenLastCalledWith('other-root', undefined);
      const retainedInputs = view.getAllByTestId(/^enriched-input-/, {
        includeHiddenElements: true,
      });
      expect(retainedInputs).toHaveLength(inputs.length);
      retainedInputs.forEach((retained, index) =>
        expect(retained).toBe(inputs[index]),
      );
      for (const [id, before] of initial) {
        expect(observed.get(id)?.runtime).toBe(before.runtime);
        expect(observed.get(id)?.width).toBe(137);
      }
      expect(mounts).toHaveBeenCalledTimes(mountCount);
      expect(unmounts).not.toHaveBeenCalled();
    }
  },
);
