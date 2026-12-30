/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { useLayoutEffect, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { EditorBlockContent } from 'react-native-block-editor/editor/core/EditorBlockContent';
import { EditorDocument } from 'react-native-block-editor/editor/core/EditorDocument';
import { EditorBlockRegistryProvider } from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import { EditorCommandsProvider } from 'react-native-block-editor/editor/core/context/EditorCommandsContext';
import {
  useRteBlockState,
  useRteEditContext,
  useRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import { BlockInstance } from 'react-native-block-editor/editor/core/runtime/BlockInstance';
import type { EditorBlock } from 'react-native-block-editor/editor/edit/types';
import type { RichTextNode } from 'react-native-block-editor/editor/types';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';

import { BlockRenderer } from '@rte-test/core/BlockRenderer';
import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { act, fireEvent, render } from '@testing-library/react-native';

import { textNodeDefinitions } from '@package-test/components/molecules/editor-widgets/text/textDefinitions';
jest.mock('@rte-test/core/text/TextWidget', () => ({ TextWidget: () => null }));

function setupPublication(mode: 'projected' | 'canonical') {
  const publications = jest.fn();
  const mounts = jest.fn();
  const unmounts = jest.fn();
  let published: RichTextNode[] = [];
  let replaceNodes!: React.Dispatch<React.SetStateAction<RichTextNode[]>>;
  let probeRuntime: ReturnType<typeof useRteWidget>['currentBlock'];
  function Probe() {
    const { node, edit, currentBlock } = useRteWidget<
      RichTextNode,
      { sourceNode: RichTextNode }
    >();
    probeRuntime = currentBlock;
    return (
      <Text onPress={() => edit!.updateData(current => ({ ...current }))}>
        {`Publish ${String(node.label)}`}
      </Text>
    );
  }
  function NativeText() {
    const edit = useRteEditContext<{ text: string }>();
    useLayoutEffect(() => {
      mounts();
      return () => unmounts();
    }, []);
    return (
      <TextInput
        testID="child-native-input"
        value={edit.data.text}
        placeholder={edit.environment.values.placeholder}
        placeholderTextColor={edit.environment.values.placeholderTextColor}
      />
    );
  }
  function Owner() {
    const { node } = useRteWidget();
    return (
      <EditorBlockContent
        id="publication-content"
        placeholder="Enter text"
        placeholderTextColor="#999999"
        nodes={node.children ?? []}
        onChange={(children, options) => {
          publications(children, options);
          published = children;
          if (mode === 'projected') {
            // A text-container owner flattens its empty trailing paragraph.
            replaceNodes(children.filter(child => child.type === 'probe'));
          }
        }}
      />
    );
  }
  const registry = createRichTextViewRegistry(undefined, [
    ...textNodeDefinitions.map(definition =>
      definition.key === 'text'
        ? { ...definition, component: NativeText }
        : definition,
    ),
    createRteWidgetDefinition({
      component: Probe,
      key: 'probe',
      wireType: 'probe',
    }),
    createRteWidgetDefinition({
      component: Owner,
      key: 'owner',
      wireType: 'owner',
    }),
  ]);
  function Document() {
    const [nodes, setNodes] = useState<RichTextNode[]>([
      { type: 'probe', label: 'Original' },
    ]);
    replaceNodes = setNodes;
    const block: EditorBlock = {
      id: 'owner',
      widgetKey: 'owner',
      data: { sourceNode: { type: 'owner', children: nodes } },
    };
    const [document] = useState(
      () => new EditorDocument([block], () => registry),
    );
    document.replace([block]);
    return (
      <RichTextContainer widgetRegistry={registry}>
        <EditorBlockRegistryProvider widgetRegistry={registry}>
          <EditorCommandsProvider
            value={{
              blocks: [block],
              updateBlocks: jest.fn(),
              setHasChangesTrue: jest.fn(),
              focusedBlockId: null,
              setFocusedBlockId: jest.fn(),
              deleteSelectedBlock: jest.fn(),
              moveBlock: jest.fn(),
              focusNonTextBlock: jest.fn(),
            }}
          >
            <BlockRenderer
              instance={document.getOrder()[0]}
              block={block}
              isSelected={false}
              onSelect={jest.fn()}
            />
          </EditorCommandsProvider>
        </EditorBlockRegistryProvider>
      </RichTextContainer>
    );
  }
  const view = render(<Document />);
  return {
    ...view,
    publications,
    mounts,
    unmounts,
    getRuntime: () => probeRuntime,
    getPublished: () => published,
    echoPublication: () => replaceNodes(published),
    replaceNodes: (nodes: RichTextNode[]) => replaceNodes(nodes),
  };
}

it('scopes a native placeholder to the first row without publishing content', () => {
  const view = setupPublication('canonical');
  expect(view.getByTestId('child-native-input').props.placeholder).toBeUndefined();
  act(() => view.replaceNodes([{ type: 'paragraph' }, { type: 'paragraph' }]));
  const [first, second] = view.getAllByTestId('child-native-input');
  expect(first.props.placeholder).toBe('Enter text');
  expect(first.props.placeholderTextColor).toBe('#999999');
  expect(second.props.placeholder).toBeUndefined();
  expect(view.publications).not.toHaveBeenCalled();
});

it('retains local inputs when the owner projects a publication back to unchanged props', () => {
  const view = setupPublication('projected');
  const input = view.getByTestId('child-native-input');
  const runtime = view.getRuntime();
  fireEvent.press(view.getByText('Publish Original'));
  expect(view.publications).toHaveBeenCalledTimes(1);
  expect(view.getPublished().map(node => node.type)).toEqual(['probe']);
  expect(view.getByTestId('child-native-input')).toBe(input);
  expect(view.getRuntime()).toBe(runtime);
  expect(view.mounts).toHaveBeenCalledTimes(1);
  expect(view.unmounts).not.toHaveBeenCalled();

  fireEvent.press(view.getByText('Publish Original'));
  expect(view.publications).toHaveBeenCalledTimes(2);
  expect(view.getByTestId('child-native-input')).toBe(input);
  expect(view.unmounts).not.toHaveBeenCalled();
});

it('acknowledges a later canonical echo without rebuilding block instances or native inputs', () => {
  const view = setupPublication('canonical');
  const input = view.getByTestId('child-native-input');
  const runtime = view.getRuntime();
  fireEvent.press(view.getByText('Publish Original'));
  expect(view.getByTestId('child-native-input')).toBe(input);
  act(() => view.echoPublication());
  expect(view.publications).toHaveBeenCalledTimes(1);
  expect(view.getRuntime()).toBe(runtime);
  expect(view.getByTestId('child-native-input')).toBe(input);
  expect(view.mounts).toHaveBeenCalledTimes(1);
  expect(view.unmounts).not.toHaveBeenCalled();
});

it('remounts native inputs and updates existing block snapshots on external replacement', () => {
  const view = setupPublication('canonical');
  fireEvent.press(view.getByText('Publish Original'));
  act(() => view.echoPublication());
  const input = view.getByTestId('child-native-input');
  const runtime = view.getRuntime();
  act(() => view.replaceNodes([{ type: 'probe', label: 'External' }]));
  expect(view.getByText('Publish External')).toBeTruthy();
  expect(view.getRuntime()).toBe(runtime);
  expect(view.getByTestId('child-native-input')).not.toBe(input);
  expect(view.publications).toHaveBeenCalledTimes(1);
  expect(view.mounts).toHaveBeenCalledTimes(2);
  expect(view.unmounts).toHaveBeenCalledTimes(1);
});

it('provides nested block instances without crossing documents or recreating them on data/move/delete', () => {
  const observed = new Map<
    string,
    NonNullable<ReturnType<typeof useRteWidget>['currentBlock']>
  >();
  function Probe() {
    const { node, currentBlock, edit } = useRteWidget<
      RichTextNode,
      { sourceNode: RichTextNode }
    >();
    const { runtime } = useRteEditContext();
    const label = String(node.label);
    if (currentBlock) observed.set(label, currentBlock);
    useRteBlockState({ isEmpty: node.empty === true });
    return (
      <>
        <Text
          onPress={() =>
            edit?.updateData(current => ({
              ...current,
              sourceNode: {
                ...current.sourceNode,
                runtimeValue: 'changed',
              },
            }))
          }
        >{`Update ${label}`}</Text>
        <Text
          onPress={() => runtime.commands?.moveBlock(runtime.blockId, 1)}
        >{`Move ${label}`}</Text>
        <Text onPress={() => edit?.remove?.()}>{`Delete ${label}`}</Text>
      </>
    );
  }
  function Container() {
    const { node, edit, currentBlock } = useRteWidget<
      RichTextNode,
      { sourceNode: RichTextNode }
    >();
    if (currentBlock) observed.set('container', currentBlock);
    return (
      <EditorBlockContent
        id="nested-runtime"
        nodes={node.children ?? []}
        onFocus={() => {}}
        onChange={children => {
          edit?.updateData(current => ({
            ...current,
            sourceNode: {
              ...current.sourceNode,
              children,
            },
          }));
        }}
      />
    );
  }
  const registry = createRichTextViewRegistry(undefined, [
    ...textNodeDefinitions,
    createRteWidgetDefinition({
      component: Probe,
      key: 'probe',
      wireType: 'probe',
    }),
    createRteWidgetDefinition({
      component: Container,
      key: 'container',
      wireType: 'container',
    }),
  ]);
  const source: RichTextNode = {
    type: 'container',
    children: [
      { type: 'probe', label: 'one', empty: true },
      { type: 'probe', label: 'two' },
    ],
  };
  const initial: EditorBlock[] = [
    { id: 'container', widgetKey: 'container', data: { sourceNode: source } },
    {
      id: 'outside',
      widgetKey: 'probe',
      data: { sourceNode: { type: 'probe', label: 'outside' } },
    },
  ];
  let stored = initial;
  function Document() {
    const [blocks, setBlocks] = useState(initial);
    stored = blocks;
    const [document] = useState(
      () => new EditorDocument(initial, () => registry),
    );
    document.replace(blocks);
    return (
      <RichTextContainer widgetRegistry={registry}>
        <EditorBlockRegistryProvider widgetRegistry={registry}>
          <EditorCommandsProvider
            value={{
              blocks,
              updateBlocks: setBlocks,
              setHasChangesTrue: () => {},
              focusedBlockId: null,
              setFocusedBlockId: () => {},
              deleteSelectedBlock: () => {},
              moveBlock: () => {},
              focusNonTextBlock: () => {},
            }}
          >
            {document.getOrder().map(instance => (
              <BlockRenderer
                key={instance.id}
                instance={instance}
                block={instance.getSnapshot()}
                isSelected={false}
                onSelect={() => {}}
              />
            ))}
          </EditorCommandsProvider>
        </EditorBlockRegistryProvider>
      </RichTextContainer>
    );
  }
  const result = render(<Document />);
  const one = observed.get('one')!;
  const two = observed.get('two')!;
  const container = observed.get('container')!;
  const outside = observed.get('outside')!;
  expect(one).toBeInstanceOf(BlockInstance);
  expect(one.prev).toBeUndefined();
  expect(one.next).toBe(two);
  expect(two.prev).toBe(one);
  expect(one.isEmpty).toBe(true);
  expect(container.next).toBe(outside);
  expect(outside.prev).toBe(container);
  expect(container.prev).toBeUndefined();
  expect(two.next?.node.type).toBe('internal-text-widget');

  fireEvent.press(result.getByText('Update one'));
  expect(observed.get('one') === one).toBe(true);
  expect(one.node.runtimeValue).toBe('changed');
  fireEvent.press(result.getByText('Move one'));
  expect(observed.get('one') === one).toBe(true);
  expect(one.prev).toBe(two);
  expect(two.prev).toBeUndefined();
  fireEvent.press(result.getByText('Delete two'));
  expect(result.queryByText('Update two')).toBeNull();
  expect(one.prev).toBeUndefined();
  expect(two.prev).toBeUndefined();
  expect(two.next).toBeUndefined();
  expect(outside.prev).toBe(container);
  expect(container.next).toBe(outside);
  const json = JSON.stringify(stored);
  expect(json).not.toContain('currentBlock');
  expect(json).not.toContain('isDecorator');
  expect(json).not.toContain('isEmpty');
  result.unmount();
  expect(one.prev).toBeUndefined();
  expect(one.next).toBeUndefined();
  expect(one.isEmpty).toBeUndefined();
});
