/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import {
  type EditorCommandsContextValue,
  EditorCommandsProvider,
  useEditorActions,
  useEditorCommands,
} from 'react-native-block-editor/editor/core/context/EditorCommandsContext';

import { WidgetRuntimeContextImpl } from '@rte-test/core/runtime/WidgetRuntimeContext';

import { act, render } from '@test-harness/rteRender';

function commands(): EditorCommandsContextValue {
  return {
    blocks: [
      { id: 'one', widgetKey: 'test', data: { label: 'One' } },
      { id: 'two', widgetKey: 'test', data: { label: 'Two' } },
    ],
    focusedBlockId: null,
    updateBlocks: jest.fn(),
    setHasChangesTrue: jest.fn(),
    setFocusedBlockId: jest.fn(),
    deleteSelectedBlock: jest.fn(),
    moveBlock: jest.fn(),
    focusNonTextBlock: jest.fn(() => true),
  };
}

function setup(value: EditorCommandsContextValue) {
  let actions!: ReturnType<typeof useEditorActions>;
  let state!: ReturnType<typeof useEditorCommands>;
  const actionRenders = jest.fn();
  const stateRenders = jest.fn();
  const Actions = React.memo(function Actions() {
    actions = useEditorActions();
    actionRenders();
    return null;
  });
  const State = React.memo(function State() {
    state = useEditorCommands();
    stateRenders();
    return null;
  });
  const screen = (next: EditorCommandsContextValue) => (
    <EditorCommandsProvider value={next}>
      <Actions />
      <State />
    </EditorCommandsProvider>
  );
  const view = render(screen(value));
  return {
    actionRenders,
    stateRenders,
    getActions: () => actions,
    getState: () => state,
    rerender: (next: EditorCommandsContextValue) => view.rerender(screen(next)),
  };
}

it('does not broadcast order, content or focus changes to action-only consumers and delegates to the latest commands', () => {
  const initial = commands();
  const view = setup(initial);
  const retained = view.getActions();
  expect(retained).not.toHaveProperty('blocks');
  expect(retained).not.toHaveProperty('focusedBlockId');
  const next = {
    ...commands(),
    blocks: [
      { ...initial.blocks[1], data: { label: 'Changed' } },
      initial.blocks[0],
    ],
    focusedBlockId: 'two',
  };
  view.rerender(next);
  expect(view.actionRenders).toHaveBeenCalledTimes(1);
  expect(view.stateRenders).toHaveBeenCalledTimes(2);
  expect(view.getActions()).toBe(retained);
  expect(view.getState().blocks).toBe(next.blocks);
  expect(view.getState().focusedBlockId).toBe('two');
  expect(retained.getBlocks()).toBe(next.blocks);

  const updater = jest.fn(
    (blocks: EditorCommandsContextValue['blocks']) => blocks,
  );
  act(() => {
    retained.updateBlocks(updater, { skipHistory: true });
    retained.setHasChangesTrue();
    retained.setFocusedBlockId('one');
    retained.deleteSelectedBlock();
    retained.moveBlock('two', -1);
    expect(retained.focusNonTextBlock('one', 'right', 'two')).toBe(true);
  });
  expect(next.updateBlocks).toHaveBeenCalledWith(updater, {
    skipHistory: true,
  });
  expect(next.setHasChangesTrue).toHaveBeenCalledTimes(1);
  expect(next.setFocusedBlockId).toHaveBeenCalledWith('one');
  expect(next.deleteSelectedBlock).toHaveBeenCalledTimes(1);
  expect(next.moveBlock).toHaveBeenCalledWith('two', -1);
  expect(next.focusNonTextBlock).toHaveBeenCalledWith('one', 'right', 'two');
  expect(initial.updateBlocks).not.toHaveBeenCalled();
  expect(initial.moveBlock).not.toHaveBeenCalled();

  const explicitBlocks = [next.blocks[0]];
  view.rerender({ ...next, getBlocks: () => explicitBlocks });
  expect(view.actionRenders).toHaveBeenCalledTimes(1);
  expect(retained.getBlocks()).toBe(explicitBlocks);
});

it('publishes real runtime and deletion-policy changes', () => {
  const initial = commands();
  const view = setup(initial);
  const runtime = new WidgetRuntimeContextImpl('document', 'root');
  view.rerender({ ...initial, runtime });
  expect(view.actionRenders).toHaveBeenCalledTimes(2);
  expect(view.getActions().runtime).toBe(runtime);

  const isBlockDeletable = jest.fn(() => false);
  view.rerender({ ...initial, runtime, isBlockDeletable });
  expect(view.actionRenders).toHaveBeenCalledTimes(3);
  expect(view.getActions().isBlockDeletable).toBe(isBlockDeletable);
  expect(view.getActions().isBlockDeletable?.(initial.blocks[0])).toBe(false);
});

it('preserves the optional insertion capability and keeps retained dispatch current', () => {
  const initial = commands();
  const view = setup(initial);
  expect(view.getActions().captureInsertionTarget).toBeUndefined();

  const first = jest.fn(() => null);
  view.rerender({ ...initial, captureInsertionTarget: first });
  expect(view.actionRenders).toHaveBeenCalledTimes(2);
  const retained = view.getActions().captureInsertionTarget!;
  const latest = jest.fn(() => null);
  view.rerender({ ...initial, captureInsertionTarget: latest });
  expect(view.actionRenders).toHaveBeenCalledTimes(2);
  expect(view.getActions().captureInsertionTarget).toBe(retained);
  const selection = { start: 1, end: 2 };
  expect(retained('two', selection)).toBeNull();
  expect(latest).toHaveBeenCalledWith('two', selection);
  expect(first).not.toHaveBeenCalled();

  view.rerender(initial);
  expect(view.actionRenders).toHaveBeenCalledTimes(3);
  expect(view.getActions().captureInsertionTarget).toBeUndefined();
});
