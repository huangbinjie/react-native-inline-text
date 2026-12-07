/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor behavior regression coverage.
 */
import React, { createRef } from 'react';
import { Pressable, Text } from 'react-native';
import {
  RichTextEditor,
  type RichTextEditorHandle,
  RichTextRenderer,
  RteDefinitionsProvider,
} from 'react-native-block-editor';
import { EditorBlockContent } from 'react-native-block-editor/editor/core/EditorBlockContent';
import {
  useRteEditContext,
  useRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import {
  type RteBusinessWidgetData,
  createRteWidgetDefinition,
} from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';

import { act, fireEvent, render } from '@testing-library/react-native';

import { withPortalHost } from '@test-harness/rteRender';
import { textNodeDefinitions } from '@package-test/components/molecules/editor-widgets/text/textDefinitions';

// Navigation drawers are outside this document/registry integration test.
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));
jest.mock('@package-test/hooks/useNotification', () => ({
  useNotification: () => ({ error: jest.fn() }),
}));
jest.mock(
  'react-native-block-editor/editor/edit/insert-block/EditorInsertBlockDrawer',
  () => ({
    EditorInsertBlockDrawer: () => null,
  }),
);
jest.mock(
  '@package-test/components/molecules/editor-widgets/text/EditorTextToolbar',
  () => ({
    EditorTextToolbar: () => null,
  }),
);
jest.mock(
  'react-native-block-editor/editor/core/text/drawers/EditorLinkDrawer',
  () => ({
    EditorLinkDrawer: () => null,
  }),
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

interface CounterData {
  value: number;
}
function Counter() {
  const { mode, node } = useRteWidget();
  return mode === 'edit' ? (
    <CounterEdit />
  ) : (
    <Text>{`view:${node.value}`}</Text>
  );
}
function CounterEdit() {
  const { data, updateData } = useRteEditContext<CounterData>();
  const { node } = useRteWidget();
  return (
    <Pressable
      onPress={() => updateData(current => ({ value: current.value + 1 }))}
    >
      <Text>{`edit:${data.value}`}</Text>
      <Text>{node.type}</Text>
    </Pressable>
  );
}
const counterDefinition = createRteWidgetDefinition<CounterData>({
  component: Counter,
  key: 'counter',
  wireType: 'counter',
  decode: node => ({ value: Number(node.value) }),
  encode: data => ({ type: 'counter', value: data.value }),
});
const opaqueNode = {
  type: 'unimplemented-widget',
  custom: { keep: true },
  children: [
    {
      type: 'autolink',
      url: 'https://example.com',
      children: [{ type: 'extended-text', text: 'Unknown subtree' }],
    },
  ],
};
const bodyJson = JSON.stringify({
  root: {
    type: 'root',
    children: [{ type: 'counter', value: 12 }, opaqueNode],
  },
});

describe('injected widget integration', () => {
  it('skips an unregistered subtree even when it contains known text nodes', () => {
    const { queryByText, rerender } = render(
      <RteDefinitionsProvider definitions={[]}>
        <RichTextRenderer bodyJson={bodyJson} />
      </RteDefinitionsProvider>,
    );
    expect(queryByText('view:12')).toBeNull();
    expect(queryByText('Unknown subtree')).toBeNull();
    rerender(
      <RteDefinitionsProvider definitions={[counterDefinition]}>
        <RichTextRenderer bodyJson={bodyJson} />
      </RteDefinitionsProvider>,
    );
    expect(queryByText('view:12')).toBeTruthy();
    expect(queryByText('Unknown subtree')).toBeNull();
  });
  it('edits normalized widget data, supports Undo/Redo and preserves unknown nodes on save', async () => {
    const ref = createRef<RichTextEditorHandle>();
    const onChangeBodyJson = jest.fn();
    const { getByText, queryByText } = render(
      <RteDefinitionsProvider definitions={[counterDefinition]}>
        <RichTextEditor
          ref={ref}
          initialBodyJson={bodyJson}
          onChangeBodyJson={onChangeBodyJson}
          autoFocusEmpty={false}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    expect(queryByText('Unknown subtree')).toBeNull();
    act(() => {
      fireEvent.press(getByText('edit:12'));
      expect(
        JSON.parse(ref.current!.getPendingBodyJson()!).root.children[0],
      ).toMatchObject({ type: 'counter', value: 13 });
    });
    expect(getByText('edit:13')).toBeTruthy();
    expect(ref.current?.getPendingBodyJson()).toBeUndefined();
    act(() => {
      expect(ref.current?.undo()).toBe(true);
    });
    expect(getByText('edit:12')).toBeTruthy();
    act(() => {
      expect(ref.current?.redo()).toBe(true);
    });
    expect(getByText('edit:13')).toBeTruthy();
    const saved = JSON.parse(await ref.current!.prepareSave());
    expect(saved.root.children).toEqual([
      { type: 'counter', value: 13 },
      opaqueNode,
    ]);
  });
  it('keeps child document writes on the latest parent model with the shared Registry', async () => {
    function Parent() {
      const edit = useRteEditContext<RteBusinessWidgetData>();
      return (
        <>
          <Pressable
            onPress={() =>
              edit.updateData(current => ({
                ...current,
                sourceNode: { ...current.sourceNode, title: 'Updated owner' },
              }))
            }
          >
            <Text>Update owner</Text>
          </Pressable>
          <EditorBlockContent
            id={`${edit.runtime.blockId}/body`}
            nodes={edit.data.sourceNode.children ?? []}
            onFocus={() => {}}
            onChange={(children, options) =>
              edit.updateData(
                current => ({
                  ...current,
                  sourceNode: { ...current.sourceNode, children },
                }),
                options,
              )
            }
          />
        </>
      );
    }
    const parentDefinition = createRteWidgetDefinition({
      component: Parent,
      key: 'parent',
      wireType: 'parent',
    });
    const ref = createRef<RichTextEditorHandle>();
    const result = render(
      <RteDefinitionsProvider
        definitions={[
          ...textNodeDefinitions,
          parentDefinition,
          counterDefinition,
        ]}
      >
        <RichTextEditor
          ref={ref}
          autoFocusEmpty={false}
          initialBodyJson={JSON.stringify({
            root: {
              type: 'root',
              children: [
                {
                  type: 'parent',
                  title: 'Before',
                  future: 'keep',
                  children: [{ type: 'counter', value: 12 }],
                },
              ],
            },
          })}
        />
      </RteDefinitionsProvider>,
      { wrapper: withPortalHost },
    );
    expect(result.getByText('counter')).toBeTruthy();
    act(() => {
      fireEvent.press(result.getByText('Update owner'));
      fireEvent.press(result.getByText('edit:12'));
    });
    expect(result.getByText('edit:13')).toBeTruthy();
    const saved = JSON.parse(await ref.current!.prepareSave()).root.children[0];
    expect(saved).toMatchObject({
      type: 'parent',
      title: 'Updated owner',
      future: 'keep',
      children: expect.arrayContaining([{ type: 'counter', value: 13 }]),
    });
    act(() => {
      expect(ref.current!.undo()).toBe(true);
    });
    expect(result.getByText('edit:12')).toBeTruthy();
  });
});
