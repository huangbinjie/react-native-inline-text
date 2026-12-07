/**
 * Reordering preserves document content, native selection and history semantics.
 * @author Bin Huang
 * @date 2026-10-19
 */
import { useRef, useState } from 'react';
import { Keyboard, type ViewInstance } from 'react-native';
import type {
  EditableRegionController,
  EditorBlockRegistryContextValue,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import type { EditorBlock } from 'react-native-block-editor/editor/edit/types';

import { useEditorBlockMovement } from '@rte-test/hooks/useEditorBlockMovement';
import { useEditorHistory } from '@rte-test/hooks/useEditorHistory';

import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';

import { act, renderHook } from '../../../jest/rteRender';

const initial = ['First', 'Second', 'Third'].map((text, index) => ({
  ...createTextBlock(text),
  id: `block-${index}`,
}));

interface SetupOptions {
  focusedId?: string;
  nonTextBlockId?: string | null;
  selectedBlockId?: string;
  measuredBlockY?: number;
  blockHeight?: number;
  previousLayoutY?: number;
  finalLayoutY?: number;
  measuredListY?: number;
}

function setup({
  focusedId = 'block-1',
  nonTextBlockId = null as string | null,
  selectedBlockId = 'block-0',
  measuredBlockY = 200,
  blockHeight = 40,
  previousLayoutY,
  finalLayoutY = previousLayoutY,
  measuredListY = 100,
}: SetupOptions = {}) {
  const selection = { start: 1, end: 4 };
  const getSelection = jest.fn(() => selection);
  const region = {
    id: focusedId,
    getSelection,
    setSelection: jest.fn(),
    focus: jest.fn(),
    setValue: jest.fn(),
  } as unknown as EditableRegionController & { setValue: jest.Mock };
  const registry = {
    focusedId,
    getRegion: (id: string) => (id === region.id ? region : undefined),
    beginNativeSync: jest.fn(),
    endNativeSync: jest.fn(),
    pushSelection: jest.fn(),
  } as unknown as EditorBlockRegistryContextValue;
  let focusHeld = false;
  jest.mocked(registry.beginNativeSync).mockImplementation(() => {
    focusHeld = true;
  });
  jest.mocked(registry.endNativeSync).mockImplementation(() => {
    focusHeld = false;
  });
  registry.setFocusedId = id => {
    if (id === null && focusHeld) return;
    registry.focusedId = id;
  };
  const scrollTo = jest.fn();
  const host = {
    scrollTo,
    measureInWindow: (
      cb: (x: number, y: number, w: number, h: number) => void,
    ) => cb(0, 100, 350, 600),
  };
  const blockView = {
    measureInWindow: (
      cb: (x: number, y: number, w: number, h: number) => void,
    ) => cb(0, measuredBlockY, 350, blockHeight),
  } as ViewInstance;
  const changed = jest.fn();
  const hiddenInput = { focus: jest.fn() };
  const scrollOffsetRef = { current: 300 };
  const { result, unmount } = renderHook(() => {
    const [blocks, setBlocks] = useState<EditorBlock[]>(initial);
    const [nonTextFocus, setNonTextFocus] = useState(nonTextBlockId);
    const current = useRef(blocks);
    const history = useEditorHistory(initial);
    const layoutY = blocks.every(
      (block, index) => block.id === initial[index]?.id,
    )
      ? previousLayoutY
      : finalLayoutY;
    const updateBlocks = jest.fn(
      (updater: (currentBlocks: EditorBlock[]) => EditorBlock[]) => {
        const next = updater(current.current);
        history.commit(current.current, next);
        current.current = next;
        setBlocks(next);
      },
    );
    const movement = useEditorBlockMovement({
      blocks,
      getBlocks: () => current.current,
      registry,
      nonTextBlockId: nonTextFocus,
      selectedBlockId,
      blockViewRefs: { current: new Map(initial.map(b => [b.id, blockView])) },
      blockListViewRef: {
        current: {
          measureInWindow: (
            cb: (x: number, y: number, w: number, h: number) => void,
          ) => cb(0, measuredListY, 350, 1000),
        } as ViewInstance,
      },
      getBlockLayout: () =>
        layoutY === undefined ? undefined : { y: layoutY, height: blockHeight },
      nonTextInputRef: { current: hiddenInput },
      scrollRef: { current: host },
      scrollOffsetRef,
      setHasChangesTrue: changed,
      updateBlocks,
    });
    return {
      ...movement,
      blocks,
      history,
      updateBlocks,
      setNonTextFocus,
      undo: () => {
        const next = history.undo(current.current);
        if (next) {
          movement.prepareMove();
          current.current = next;
          setBlocks(next);
        }
      },
      redo: () => {
        const next = history.redo(current.current);
        if (next) {
          movement.prepareMove();
          current.current = next;
          setBlocks(next);
        }
      },
    };
  });
  return {
    result,
    unmount,
    region,
    getSelection,
    registry,
    scrollTo,
    selection,
    changed,
    hiddenInput,
    scrollOffsetRef,
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'addListener');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('moves the focused block instead of stale selection, preserving block objects and one-step history', () => {
  const { result, changed } = setup();
  act(() => result.current.moveSelectedBlock(-1));
  expect(result.current.blocks).toEqual([initial[1], initial[0], initial[2]]);
  expect(result.current.blocks[0]).toBe(initial[1]);
  expect(result.current.canMoveBlockUp).toBe(false);
  expect(result.current.canMoveBlockDown).toBe(true);
  expect(changed).toHaveBeenCalledTimes(1);
  act(() => result.current.undo());
  expect(result.current.blocks).toEqual(initial);
  expect(result.current.history.canUndoNow()).toBe(false);
  act(() => result.current.redo());
  expect(result.current.blocks).toEqual([initial[1], initial[0], initial[2]]);
});

it.each([-1, 0, 3, 0.5, Number.NaN])(
  'rejects invalid or out-of-range moves (%s) without dirtying or recording history',
  delta => {
    const { result, changed } = setup({ focusedId: 'block-0' });
    act(() => result.current.moveBlock('block-0', delta));
    expect(result.current.blocks).toBe(initial);
    expect(changed).not.toHaveBeenCalled();
    expect(result.current.history.canUndoNow()).toBe(false);
  },
);

it('keeps redo after a boundary no-op and ignores a missing block', () => {
  const { result, changed } = setup({ focusedId: 'block-0' });
  act(() => result.current.moveSelectedBlock(1));
  act(() => result.current.undo());
  changed.mockClear();
  act(() => {
    result.current.moveSelectedBlock(-1);
    result.current.moveBlock('deleted', 1);
  });
  expect(changed).not.toHaveBeenCalled();
  expect(result.current.history.canRedoNow()).toBe(true);
});

it.each([
  'unrelated-cell-id',
  'layout-column-input',
  'collapsible-title-input',
])(
  'does not publish document reordering from a nested input (%s)',
  async focusedId => {
    const { result, registry, region, changed } = setup({
      focusedId,
    });
    expect(result.current.canReorderBlocks).toBe(false);
    expect(result.current.canMoveBlockUp).toBe(false);
    expect(result.current.canMoveBlockDown).toBe(false);
    act(() => {
      result.current.moveSelectedBlock(1);
      result.current.moveSelectedBlock(-1);
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
      await Promise.resolve();
    });
    expect(result.current.blocks).toBe(initial);
    expect(registry.focusedId).toBe(focusedId);
    expect(changed).not.toHaveBeenCalled();
    expect(result.current.history.canUndoNow()).toBe(false);
    expect(region.setSelection).not.toHaveBeenCalled();
    expect(region.focus).not.toHaveBeenCalled();
    expect(region.setValue).not.toHaveBeenCalled();
  },
);

it('uses the non-text cursor block instead of stale text selection', () => {
  const { result } = setup({ nonTextBlockId: 'block-2' });
  expect(result.current.canMoveBlockDown).toBe(false);
  act(() => result.current.moveSelectedBlock(-1));
  expect(result.current.blocks).toEqual([initial[0], initial[2], initial[1]]);
});

it('reads the latest order on rapid consecutive clicks', () => {
  const { result } = setup({ focusedId: 'block-0' });
  act(() => {
    result.current.moveSelectedBlock(1);
    result.current.moveSelectedBlock(1);
    result.current.moveSelectedBlock(1);
  });
  expect(result.current.blocks).toEqual([initial[1], initial[2], initial[0]]);
});

it('does not restore an old selection after focus switches', async () => {
  const { result, registry, region } = setup();
  act(() => result.current.moveSelectedBlock(1));
  registry.focusedId = 'another-input';
  await act(async () => {
    jest.advanceTimersByTime(32);
    await Promise.resolve();
  });
  expect(region.setSelection).not.toHaveBeenCalled();
  expect(region.focus).not.toHaveBeenCalled();
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
});

it('keeps native focus and toolbar state through a transient reorder blur', async () => {
  const { result, registry, region, selection } = setup();
  act(() => {
    result.current.moveSelectedBlock(1);
    registry.setFocusedId(null);
  });
  expect(registry.focusedId).toBe(region.id);
  expect(registry.beginNativeSync).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(region.focus).toHaveBeenCalledTimes(1);
  expect(region.setSelection).toHaveBeenCalledWith(selection);
  expect(registry.focusedId).toBe(region.id);
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
  registry.setFocusedId(null);
  expect(registry.focusedId).toBeNull();
});

it('restores dragged input focus and selection without moving the viewport', async () => {
  const { result, registry, region, selection, scrollTo } = setup({
    previousLayoutY: 150,
    finalLayoutY: 850,
    measuredBlockY: 800,
  });
  act(() => {
    result.current.prepareMove('block-1', { preserveViewport: true });
    result.current.updateBlocks(current => [
      current[0],
      current[2],
      current[1],
    ]);
    registry.setFocusedId(null);
  });
  expect(registry.focusedId).toBe(region.id);
  expect(registry.beginNativeSync).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(region.focus).toHaveBeenCalledTimes(1);
  expect(region.setSelection).toHaveBeenCalledWith(selection);
  expect(registry.pushSelection).toHaveBeenCalledWith(region.id, selection);
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
  expect(scrollTo).not.toHaveBeenCalled();
});

it('bridges the visible keyboard before reordering and releases it after restoring text focus', async () => {
  jest.mocked(Keyboard.isVisible).mockReturnValue(true);
  const { result, registry, region, selection, hiddenInput, getSelection } =
    setup();
  const updateBlocks = result.current.updateBlocks;
  act(() => {
    result.current.moveSelectedBlock(1);
    registry.setFocusedId(null);
  });
  expect(registry.focusedId).toBe(region.id);
  expect(hiddenInput.focus).toHaveBeenCalledTimes(1);
  expect(getSelection.mock.invocationCallOrder[0]).toBeLessThan(
    hiddenInput.focus.mock.invocationCallOrder[0],
  );
  expect(
    jest.mocked(registry.beginNativeSync).mock.invocationCallOrder[0],
  ).toBeLessThan(hiddenInput.focus.mock.invocationCallOrder[0]);
  expect(hiddenInput.focus.mock.invocationCallOrder[0]).toBeLessThan(
    updateBlocks.mock.invocationCallOrder[0],
  );

  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(region.focus).toHaveBeenCalledTimes(1);
  expect(region.setSelection).toHaveBeenCalledWith(selection);
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
  expect(jest.mocked(region.focus!).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(region.setSelection).mock.invocationCallOrder[0],
  );
  expect(
    jest.mocked(region.setSelection).mock.invocationCallOrder[0],
  ).toBeLessThan(
    jest.mocked(registry.endNativeSync).mock.invocationCallOrder[0],
  );
});

it('does not focus the temporary receiver when the keyboard is hidden', async () => {
  const { result, hiddenInput } = setup();
  act(() => result.current.moveSelectedBlock(1));
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(hiddenInput.focus).not.toHaveBeenCalled();
});

it.each([40, 800])(
  'follows the editing position even while the moved block is visible (height %s)',
  async blockHeight => {
    const { result, scrollTo, scrollOffsetRef } = setup({
      previousLayoutY: 150,
      finalLayoutY: 250,
      measuredListY: 100,
      measuredBlockY: 350,
      blockHeight,
    });
    act(() => result.current.moveSelectedBlock(1));
    // A keyboard-aware auto-scroll between focus and measurement must not change
    // the original anchor used by the move.
    scrollOffsetRef.current = 350;
    await act(async () => {
      jest.advanceTimersByTime(64);
      await Promise.resolve();
    });
    expect(scrollTo).toHaveBeenCalledWith({ y: 400, animated: false });
  },
);

it('reveals the final layout after undo while native measurement is still animating', async () => {
  const { result, scrollTo, scrollOffsetRef } = setup({
    focusedId: 'block-0',
    previousLayoutY: 0,
    finalLayoutY: 600,
    measuredListY: 100,
    measuredBlockY: 300,
  });
  act(() => result.current.moveSelectedBlock(1));
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  scrollTo.mockClear();
  scrollOffsetRef.current = 600;

  act(() => result.current.undo());
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(result.current.blocks).toEqual(initial);
  // The restored first block's layout is 0; the in-flight animation still
  // measures 200 relative to the list and must not leave the scroll at 200.
  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
});

it('keeps the hidden media cursor focused and releases its blur guard after moving', async () => {
  const { result, hiddenInput, registry } = setup({
    nonTextBlockId: 'block-2',
  });
  act(() => result.current.moveSelectedBlock(-1));
  expect(result.current.isPreservingNonTextFocus()).toBe(true);
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(hiddenInput.focus).toHaveBeenCalledTimes(1);
  expect(result.current.isPreservingNonTextFocus()).toBe(false);
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
});

it('releases the focus transaction when unmounted before the move completes', async () => {
  const { result, region, registry, unmount } = setup();
  act(() => result.current.moveSelectedBlock(1));
  unmount();
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(region.focus).not.toHaveBeenCalled();
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
});

it('respects an explicit blur before focus restoration completes', async () => {
  const { result, region, registry, scrollTo } = setup();
  act(() => {
    result.current.moveSelectedBlock(1);
    result.current.cancelMove();
    registry.setFocusedId(null);
  });
  await act(async () => {
    jest.advanceTimersByTime(64);
    await Promise.resolve();
  });
  expect(registry.focusedId).toBeNull();
  expect(region.focus).not.toHaveBeenCalled();
  expect(scrollTo).not.toHaveBeenCalled();
  expect(registry.endNativeSync).toHaveBeenCalledTimes(1);
});

it('reveals a block below the keyboard and toolbar using the existing scroll host', async () => {
  const { result, scrollTo } = setup({ measuredBlockY: 430, blockHeight: 40 });
  jest.spyOn(Keyboard, 'metrics').mockReturnValue({
    screenX: 0,
    screenY: 500,
    width: 350,
    height: 300,
  });
  act(() => result.current.moveSelectedBlock(1));
  await act(async () => {
    jest.advanceTimersByTime(32);
    await Promise.resolve();
  });
  expect(scrollTo).toHaveBeenCalledWith({ y: 336, animated: false });
});

it('does not scroll a visible block and cancels pending reveal on unmount', async () => {
  const { result, scrollTo, unmount } = setup();
  act(() => result.current.moveSelectedBlock(1));
  await act(async () => {
    jest.advanceTimersByTime(32);
    await Promise.resolve();
  });
  expect(scrollTo).not.toHaveBeenCalled();
  act(() => result.current.moveSelectedBlock(-1));
  unmount();
  await act(async () => {
    jest.advanceTimersByTime(32);
    await Promise.resolve();
  });
  expect(scrollTo).not.toHaveBeenCalled();
});

async function showKeyboard() {
  const callback = jest
    .mocked(Keyboard.addListener)
    .mock.calls.find(([event]) => event === 'keyboardDidShow')![1];
  await act(async () => {
    callback({} as never);
    await Promise.resolve();
  });
}

it.each([
  [430, 40, 336],
  [600, 40, 506],
  [600, 1000, 792],
])(
  'reveals a dropped block after keyboard restore (y=%s, height=%s)',
  async (measuredBlockY, blockHeight, expectedY) => {
    jest.mocked(Keyboard.metrics).mockReturnValue({
      screenX: 0,
      screenY: 500,
      width: 350,
      height: 300,
    });
    const { result, scrollTo, hiddenInput, registry } = setup({
      nonTextBlockId: 'block-1',
      measuredBlockY,
      blockHeight,
    });
    act(() => result.current.revealAfterKeyboard('block-1'));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(hiddenInput.focus).not.toHaveBeenCalled();
    expect(registry.beginNativeSync).not.toHaveBeenCalled();
    await showKeyboard();
    expect(scrollTo).toHaveBeenCalledWith({ y: expectedY, animated: false });
    await showKeyboard();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  },
);

it('keeps a dropped block still when it already fits above the keyboard', async () => {
  jest.mocked(Keyboard.metrics).mockReturnValue({
    screenX: 0,
    screenY: 500,
    width: 350,
    height: 300,
  });
  const { result, scrollTo } = setup({ nonTextBlockId: 'block-1' });
  act(() => result.current.revealAfterKeyboard('block-1'));
  await showKeyboard();
  expect(scrollTo).not.toHaveBeenCalled();
});

it.each([false, true])(
  'reveals the focused text below an insertion (keyboard already visible: %s)',
  async keyboardVisible => {
    jest.mocked(Keyboard.isVisible).mockReturnValue(keyboardVisible);
    jest.mocked(Keyboard.metrics).mockReturnValue({
      screenX: 0,
      screenY: 500,
      width: 350,
      height: 300,
    });
    const { result, scrollTo } = setup({ measuredBlockY: 600 });
    act(() => result.current.revealAfterKeyboard('block-1', 'block-1'));
    expect(scrollTo).not.toHaveBeenCalled();

    if (keyboardVisible) {
      await act(async () => {
        jest.advanceTimersByTime(16);
      });
    } else {
      await showKeyboard();
    }

    expect(scrollTo).toHaveBeenCalledWith({ y: 506, animated: false });
  },
);

it.each(['unrequested', 'canceled', 'focus changed'])(
  'does not reveal an old owner after the keyboard opens (%s)',
  async reason => {
    const { result, scrollTo } = setup({
      nonTextBlockId: 'block-1',
      measuredBlockY: 800,
    });
    act(() => {
      if (reason !== 'unrequested')
        result.current.revealAfterKeyboard('block-1');
      if (reason === 'canceled') result.current.cancelMove();
      if (reason === 'focus changed') result.current.setNonTextFocus(null);
    });
    await showKeyboard();
    expect(scrollTo).not.toHaveBeenCalled();
  },
);
