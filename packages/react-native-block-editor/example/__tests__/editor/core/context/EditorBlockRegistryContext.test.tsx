/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { useEffect } from 'react';
import {
  type EditableRegionController,
  EditorBlockRegistryProvider,
  FULL_CAPABILITIES,
  useBlockRegistry,
  useFocusedRegionData,
  useIsRegionFocused,
} from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';

import { WidgetRuntimeContextImpl } from '@rte-test/core/runtime/WidgetRuntimeContext';
import { useBlockKeyboardReceiver } from '@rte-test/core/runtime/useBlockKeyboardReceiver';
import { act, render } from '@test-harness/rteRender';

function RegistryHarness({
  onReady,
  onData,
  onSelection,
}: {
  onReady(registry: ReturnType<typeof useBlockRegistry>): void;
  onData?: (data: unknown) => void;
  onSelection?: (selection: { start: number; end: number } | null) => void;
}) {
  const registry = useBlockRegistry();
  const { focusedData, focusedSelection } = useFocusedRegionData();

  useEffect(() => {
    onReady(registry);
  }, [onReady, registry]);
  useEffect(() => {
    onData?.(focusedData);
  }, [focusedData, onData]);
  useEffect(() => {
    onSelection?.(focusedSelection);
  }, [focusedSelection, onSelection]);

  return null;
}

function RegistryRenderCounter({
  onReady,
  onRender,
}: {
  onReady(registry: ReturnType<typeof useBlockRegistry>): void;
  onRender(): void;
}) {
  const registry = useBlockRegistry();
  onRender();
  useEffect(() => {
    onReady(registry);
  }, [onReady, registry]);
  return null;
}

describe('EditorBlockRegistryProvider', () => {
  it('only rerenders regions whose own focus changed', () => {
    let registry!: ReturnType<typeof useBlockRegistry>;
    const renderRegion = jest.fn();
    const Focus = React.memo(function Focus({ id }: { id: string }) {
      const focused = useIsRegionFocused(id);
      renderRegion(id, focused);
      return null;
    });
    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness
          onReady={value => {
            registry = value;
          }}
        />
        <Focus id="one" />
        <Focus id="two" />
        <Focus id="three" />
      </EditorBlockRegistryProvider>,
    );
    act(() => registry.setFocusedId('one'));
    renderRegion.mockClear();
    act(() => registry.setFocusedId('two'));
    expect(renderRegion.mock.calls).toEqual([
      ['one', false],
      ['two', true],
    ]);
  });
  it('exposes current focus to retained callbacks inside the same React batch', () => {
    let registry!: ReturnType<typeof useBlockRegistry>;
    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness
          onReady={next => {
            registry = next;
          }}
        />
      </EditorBlockRegistryProvider>,
    );
    const retained = registry;
    act(() => {
      retained.setFocusedId('outside');
      expect(retained.focusedId).toBe('outside');
      retained.setFocusedId('cell');
      expect(retained.focusedId).toBe('cell');
    });
    act(() => retained.setFocusedId(null));
    expect(retained.focusedId).toBeNull();
  });
  it('releases the latest native input and clears editor focus through one shared action', () => {
    let registry!: ReturnType<typeof useBlockRegistry>;
    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness
          onReady={next => {
            registry = next;
          }}
        />
      </EditorBlockRegistryProvider>,
    );
    const blurA = jest.fn(),
      blurB = jest.fn();
    const release = registry.blurFocusedInput;
    act(() => {
      for (const [id, blur] of [
        ['a', blurA],
        ['b', blurB],
      ] as const) {
        registry.register({
          id,
          getData: () => ({}),
          getSelection: () => null,
          ref: { current: { blur } },
          capabilities: FULL_CAPABILITIES,
        } as never);
      }
      registry.setFocusedId('a');
      registry.setFocusedId('b');
      release();
    });
    expect(blurA).not.toHaveBeenCalled();
    expect(blurB).toHaveBeenCalledTimes(1);
    expect(registry.focusedId).toBeNull();
    expect(registry.focusedData).toBeNull();
    act(() => release());
    expect(blurB).toHaveBeenCalledTimes(1);
  });

  it('does not let an old same-id controller unregister the replacement', () => {
    let registry: ReturnType<typeof useBlockRegistry> | null = null;
    let focusedData: unknown = null;
    const onReady = (nextRegistry: ReturnType<typeof useBlockRegistry>) => {
      registry = nextRegistry;
    };
    const onData = (nextData: unknown) => {
      focusedData = nextData;
    };
    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness onReady={onReady} onData={onData} />
      </EditorBlockRegistryProvider>,
    );

    const createHandle = () =>
      ({
        capabilities: FULL_CAPABILITIES,
        commands: {
          deleteBlock: jest.fn(),
          moveBlock: jest.fn(),
        },
        getData: () => ({} as never),
        getSelection: () => null,
        id: 'same-id',
        persist: jest.fn(),
        ref: null,
        setSelection: jest.fn(),
        type: 'text',
      } as EditableRegionController);
    const first = createHandle();
    const replacement = createHandle();

    act(() => {
      registry?.register(first);
      registry?.register(replacement);
      registry?.setFocusedId('same-id');
      registry?.pushData('same-id', { marker: 'stale' } as never, first);
      registry?.unregister(first);
    });

    expect(
      (registry as ReturnType<typeof useBlockRegistry> | null)?.getRegion(
        'same-id',
      ),
    ).toBe(replacement);
    expect(focusedData).not.toEqual({ marker: 'stale' });
  });

  it('does not rerender when the focused selection value is unchanged', () => {
    let registry: ReturnType<typeof useBlockRegistry> | null = null;
    let renderCount = 0;
    const onReady = (nextRegistry: ReturnType<typeof useBlockRegistry>) => {
      registry = nextRegistry;
    };
    const handle = {
      capabilities: FULL_CAPABILITIES,
      getData: () => ({} as never),
      getSelection: () => ({ end: 0, start: 0 }),
      id: 'selection-block',
      persist: jest.fn(),
      ref: null,
      type: 'text',
      setSelection: jest.fn(),
      commands: { deleteBlock: jest.fn() },
    } as EditableRegionController;

    render(
      <EditorBlockRegistryProvider>
        <RegistryRenderCounter
          onReady={onReady}
          onRender={() => {
            renderCount += 1;
          }}
        />
      </EditorBlockRegistryProvider>,
    );

    act(() => {
      registry?.register(handle);
      registry?.setFocusedId(handle.id);
    });
    const renderCountAfterFocus = renderCount;

    act(() => {
      registry?.setFocusedId(handle.id);
      registry?.pushSelection(handle.id, { end: 0, start: 0 });
      registry?.pushSelection(handle.id, { end: 0, start: 0 });
    });

    expect(renderCount).toBe(renderCountAfterFocus);
  });

  it('ignores selection events from a block that is no longer focused', () => {
    let registry: ReturnType<typeof useBlockRegistry> | null = null;
    const selections: Array<{ start: number; end: number } | null> = [];

    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness
          onReady={nextRegistry => (registry = nextRegistry)}
          onSelection={selection => selections.push(selection)}
        />
      </EditorBlockRegistryProvider>,
    );

    act(() => {
      registry?.setFocusedId('active');
      registry?.pushSelection('active', { end: 2, start: 1 });
    });
    act(() => {
      registry?.pushSelection('stale', { end: 99, start: 98 });
    });

    expect(selections.at(-1)).toEqual({ end: 2, start: 1 });
  });

  it('holds focus synchronously through overlapping native sync transactions', () => {
    let registry: ReturnType<typeof useBlockRegistry> | null = null;
    render(
      <EditorBlockRegistryProvider>
        <RegistryHarness onReady={next => (registry = next)} />
      </EditorBlockRegistryProvider>,
    );
    const clearWithOldCallback = registry!.setFocusedId;
    act(() => {
      registry!.setFocusedId('editing-region');
      registry!.beginNativeSync();
      registry!.beginNativeSync();
      clearWithOldCallback(null);
    });
    expect(registry!.focusedId).toBe('editing-region');
    expect(registry!.nativeSyncing).toBe(true);
    act(() => {
      registry!.endNativeSync();
      clearWithOldCallback(null);
    });
    expect(registry!.focusedId).toBe('editing-region');
    expect(registry!.nativeSyncing).toBe(true);
    act(() => {
      registry!.endNativeSync();
      clearWithOldCallback(null);
    });
    expect(registry!.focusedId).toBeNull();
    expect(registry!.nativeSyncing).toBe(false);
  });
});

it('attaches a fresh keyboard receiver when the parent runtime changes', () => {
  function Receiver({ parent }: { parent: WidgetRuntimeContextImpl }) {
    useBlockKeyboardReceiver('receiver', parent, React.useRef(null), jest.fn(), () => null, jest.fn());
    return null;
  }
  const first = new WidgetRuntimeContextImpl('block', 'custom');
  const second = new WidgetRuntimeContextImpl('block', 'custom');
  const tree = (parent: WidgetRuntimeContextImpl) => (
    <EditorBlockRegistryProvider>
      <Receiver parent={parent} />
    </EditorBlockRegistryProvider>
  );
  const view = render(tree(first));
  expect(first.containsRegion('receiver')).toBe(true);
  view.rerender(tree(second));
  expect(first.containsRegion('receiver')).toBe(false);
  expect(second.containsRegion('receiver')).toBe(true);
  view.unmount();
  expect(second.containsRegion('receiver')).toBe(false);
});
