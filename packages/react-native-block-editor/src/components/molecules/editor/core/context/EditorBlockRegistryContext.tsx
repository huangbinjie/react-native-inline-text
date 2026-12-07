/**
 * EditorBlockRegistryContext — block 注册表。
 *
 * 每个可编辑 region（TextWidget 的顶层或嵌套 input mode）
 * mount 时向注册表注册自己的 EditableRegionController，包含：
 * - ref（native 同步）
 * - getData()（数据快照）
 * - persist(html)（持久化到数据源）
 * - capabilities（toolbar 能力声明）
 *
 * 消费者（Format drawer / Toolbar / etc.）通过 useFocusedRegion() 获取当前
 * 聚焦 region controller，统一读数据、调命令，无需区分 Widget 类型。
 */
import { useMemoizedFn } from 'ahooks';
import { isEqual } from 'es-toolkit';
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { EditorTextFormatState } from "../text/inlineTextInputTypes";

import type { EditorTextBlockData, EditorTextStyle } from '../../edit/types';
import { WidgetRegistry } from '../registry/WidgetRegistry';
import type { EditableRegionController } from '../runtime/controllers';
import {
  BlockRenderState,
  useBlockRenderState,
  useBlockRenderValue,
} from './BlockRenderState';

export type { EditableRegionController } from '../runtime/controllers';

function areSelectionsEqual(
  left: import('../../edit/types').EditorTextSelectionRange | null,
  right: import('../../edit/types').EditorTextSelectionRange | null,
): boolean {
  return left?.start === right?.start && left?.end === right?.end;
}

// ---------------------------------------------------------------------------
// BlockData — block 的数据快照（对齐 EditorInputData 结构）
// ---------------------------------------------------------------------------

export type BlockData = EditorTextBlockData & {
  defaultStyle: EditorTextStyle;
};

// ---------------------------------------------------------------------------
// BlockCapabilities — toolbar 能力声明
// ---------------------------------------------------------------------------

export interface BlockCapabilities {
  /** BIUS + Color + Link + Align + Typography */
  formatting: boolean;
  /** Indent / Outdent */
  indent: boolean;
  /** Whether this region accepts block insertion, including async insertion. */
  insertBlock: boolean;
}

/** 所有按钮都启用的默认能力 */
export const FULL_CAPABILITIES: BlockCapabilities = {
  formatting: true,
  indent: true,
  insertBlock: true,
};

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export interface EditorBlockRegistryContextValue {
  widgetRegistry: WidgetRegistry;
  register(handle: EditableRegionController): void;
  unregister(handle: EditableRegionController): void;
  getRegion(id: string): EditableRegionController | undefined;
  focusedId: string | null;
  setFocusedId(id: string | null): void;
  /** Release the current native input and its editor focus together. */
  blurFocusedInput(): void;
  focusedData: BlockData | null;
  focusedSelection: import('../../edit/types').EditorTextSelectionRange | null;
  focusedEnrichedState: EditorTextFormatState | null;
  nativeSyncing: boolean;
  /** Synchronous, nestable focus hold; every begin must have a matching end. */
  beginNativeSync(): void;
  endNativeSync(): void;
  pushData(
    id: string,
    data: BlockData,
    source?: EditableRegionController,
  ): void;
  pushSelection(
    id: string,
    selection: import('../../edit/types').EditorTextSelectionRange | null,
    source?: EditableRegionController,
  ): void;
  pushEnrichedState(
    id: string,
    state: EditorTextFormatState | null,
    source?: EditableRegionController,
  ): void;
}

export type EditorBlockRegistryActions = Omit<
  EditorBlockRegistryContextValue,
  'focusedData' | 'focusedSelection' | 'focusedEnrichedState' | 'nativeSyncing'
> & {
  subscribeFocus(listener: () => void): () => void;
};

const EditorBlockRegistryContext =
  createContext<EditorBlockRegistryContextValue | null>(null);
const EditorBlockRegistryActionsContext =
  createContext<EditorBlockRegistryActions | null>(null);
const FocusedRegionContext = createContext<BlockRenderState<true> | null>(null);
const SelectedTextContext = createContext<BlockRenderState<true> | null>(null);

export function EditorBlockRegistryProvider({
  children,
  widgetRegistry: providedWidgetRegistry,
}: {
  children: React.ReactNode;
  widgetRegistry?: WidgetRegistry;
}) {
  const widgetRegistry = useMemo(
    () => providedWidgetRegistry ?? new WidgetRegistry(),
    [providedWidgetRegistry],
  );
  const handlesRef = useRef(new Map<string, EditableRegionController>());
  const [focusedId, setFocusedIdRaw] = useState<string | null>(null);
  const [focusedData, setFocusedData] = useState<BlockData | null>(null);
  const [focusedSelection, setFocusedSelection] = useState<
    import('../../edit/types').EditorTextSelectionRange | null
  >(null);
  const hasSelectedText = focusedSelection?.start !== focusedSelection?.end;
  const selectedTextRegions = useMemo(
    () =>
      new Map<string, true>(
        focusedId && hasSelectedText ? [[focusedId, true]] : [],
      ),
    [focusedId, hasSelectedText],
  );
  const selectedText = useBlockRenderState(selectedTextRegions);
  const [focusedEnrichedState, setFocusedEnrichedState] =
    useState<EditorTextFormatState | null>(null);
  const [nativeSyncing, setNativeSyncing] = useState(false);
  const nativeSyncDepthRef = useRef(0);

  // ref 追踪 focusedId，避免 push 回调闭包捕获旧值
  const focusedIdRef = useRef<string | null>(null);
  const [focusedRegions] = useState(
    () => new BlockRenderState<true>(new Map()),
  );
  const focusListeners = useRef(new Set<() => void>());
  const subscribeFocus = useCallback((listener: () => void) => {
    const listeners = focusListeners.current;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const publishFocus = useCallback(
    (id: string | null) => {
      if (focusedIdRef.current === id) return;
      focusedIdRef.current = id;
      setFocusedIdRaw(id);
      // Publish the intent before React renders any newly inserted region.
      focusedRegions.replace(new Map(id === null ? [] : [[id, true]]));
      focusListeners.current.forEach(notify => notify());
    },
    [focusedRegions],
  );

  const register = useCallback((handle: EditableRegionController) => {
    handlesRef.current.set(handle.id, handle);
  }, []);

  const unregister = useCallback(
    (handle: EditableRegionController) => {
      if (handlesRef.current.get(handle.id) !== handle) {
        return;
      }
      handlesRef.current.delete(handle.id);
      if (focusedIdRef.current === handle.id) {
        publishFocus(null);
        setFocusedData(null);
        setFocusedSelection(null);
        setFocusedEnrichedState(null);
      }
    },
    [publishFocus],
  );

  const getRegion = useCallback((id: string) => handlesRef.current.get(id), []);

  /** push 回调：由调用方（TextWidget 等）确保只在 focused block 上调用。
   *  focusedIdRef 在 setFocusedId 中同步更新，避免迟到的 native event 覆盖当前块。 */
  const pushData = useMemoizedFn(
    (id: string, data: BlockData, source?: EditableRegionController) => {
      if (source && handlesRef.current.get(id) !== source) return;
      if (focusedIdRef.current !== id) return;
      setFocusedData(currentData =>
        isEqual(currentData, data) ? currentData : data,
      );
    },
  );
  const beginNativeSync = useMemoizedFn(() => {
    nativeSyncDepthRef.current += 1;
    setNativeSyncing(true);
  });
  const endNativeSync = useMemoizedFn(() => {
    nativeSyncDepthRef.current = Math.max(0, nativeSyncDepthRef.current - 1);
    setNativeSyncing(nativeSyncDepthRef.current > 0);
  });

  const pushSelection = useMemoizedFn(
    (
      id: string,
      selection: import('../../edit/types').EditorTextSelectionRange | null,
      source?: EditableRegionController,
    ) => {
      if (source && handlesRef.current.get(id) !== source) return;
      if (focusedIdRef.current !== id) return;
      setFocusedSelection(currentSelection =>
        areSelectionsEqual(currentSelection, selection)
          ? currentSelection
          : selection,
      );
    },
  );

  const pushEnrichedState = useMemoizedFn(
    (
      id: string,
      state: EditorTextFormatState | null,
      source?: EditableRegionController,
    ) => {
      if (source && handlesRef.current.get(id) !== source) return;
      if (focusedIdRef.current !== id) return;
      setFocusedEnrichedState(currentState =>
        isEqual(currentState, state) ? currentState : state,
      );
    },
  );

  /** enrichedState 不从 handle 读（ref-only），由调用方按焦点生命周期清空。 */
  const refreshFocusedSnapshot = useCallback(
    (handle: EditableRegionController) => {
      const data = handle.getData();
      const selection = handle.getSelection?.() ?? { start: 0, end: 0 };
      setFocusedData(currentData =>
        isEqual(currentData, data) ? currentData : data,
      );
      setFocusedSelection(currentSelection =>
        areSelectionsEqual(currentSelection, selection)
          ? currentSelection
          : selection,
      );
    },
    [],
  );

  /** 切换 focus 时从 registry 读取快照；新 block 未注册时在微任务中重试。 */
  const setFocusedId = useCallback(
    (id: string | null) => {
      if (id === null && nativeSyncDepthRef.current > 0) {
        // Native textStorage updates can emit a transient blur before the
        // sync transaction republishes the current region state.
        return;
      }
      const previousFocusedId = focusedIdRef.current;
      publishFocus(id);
      if (!id) {
        setFocusedData(null);
        setFocusedSelection(null);
        setFocusedEnrichedState(null);
        return;
      }

      const handle = handlesRef.current.get(id);
      if (handle) {
        refreshFocusedSnapshot(handle);
        if (previousFocusedId !== id) {
          // 切换 block 时清空 enriched state，避免旧 block 的 BIUS 残留
          // 到新 block 的 toolbar 上（新 block mount 后 native 会发 onChangeState）。
          setFocusedEnrichedState(null);
        }
        return;
      }

      // 新 block 尚未注册：清空选区与 enriched state，但保留 focusedData，
      // 等待子组件挂载后的 pushData 或这次微任务重试。
      setFocusedSelection(null);
      setFocusedEnrichedState(null);
      Promise.resolve().then(() => {
        const registeredHandle = handlesRef.current.get(id);
        if (registeredHandle) refreshFocusedSnapshot(registeredHandle);
      });
    },
    [publishFocus, refreshFocusedSnapshot],
  );

  const blurFocusedInput = useCallback(() => {
    const id = focusedIdRef.current;
    if (!id) return;
    const handle = handlesRef.current.get(id);
    if (handle?.blur) handle.blur();
    else handle?.ref?.current?.blur();
    setFocusedId(null);
  }, [setFocusedId]);

  const actions = useMemo<EditorBlockRegistryActions>(
    () => ({
      widgetRegistry,
      register,
      unregister,
      getRegion,
      // Native focus and ancestor touch capture can run in one React batch.
      // Retained callbacks/controllers must read the latest intent immediately.
      get focusedId() {
        return focusedIdRef.current;
      },
      setFocusedId,
      subscribeFocus,
      blurFocusedInput,
      beginNativeSync,
      endNativeSync,
      pushData,
      pushSelection,
      pushEnrichedState,
    }),
    [
      widgetRegistry,
      register,
      unregister,
      getRegion,
      setFocusedId,
      subscribeFocus,
      blurFocusedInput,
      beginNativeSync,
      endNativeSync,
      pushData,
      pushSelection,
      pushEnrichedState,
    ],
  );
  const value = useMemo(
    () => ({
      ...actions,
      get focusedId() {
        return actions.focusedId;
      },
      focusedData,
      focusedSelection,
      focusedEnrichedState,
      nativeSyncing,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Notify focus subscribers while retaining the synchronous getter.
    [
      actions,
      focusedId,
      focusedData,
      focusedSelection,
      focusedEnrichedState,
      nativeSyncing,
    ],
  );

  return (
    <EditorBlockRegistryActionsContext.Provider value={actions}>
      <EditorBlockRegistryContext.Provider value={value}>
        <FocusedRegionContext.Provider value={focusedRegions}>
          <SelectedTextContext.Provider value={selectedText}>
            {children}
          </SelectedTextContext.Provider>
        </FocusedRegionContext.Provider>
      </EditorBlockRegistryContext.Provider>
    </EditorBlockRegistryActionsContext.Provider>
  );
}

/**
 * 获取当前聚焦 block 的 handle。
 * Format drawer / Toolbar 等消费者用此 hook 统一读数据、调命令。
 */
export function useFocusedRegion(): EditableRegionController | null {
  const ctx = useContext(EditorBlockRegistryContext);
  if (!ctx) {
    throw new Error(
      'useFocusedRegion must be used within EditorBlockRegistryProvider',
    );
  }
  if (!ctx.focusedId) return null;
  return ctx.getRegion(ctx.focusedId) ?? null;
}

/**
 * 获取当前聚焦 block 的 reactive 数据。
 * Toolbar / Drawer 用此 hook 读取 focusedData / focusedSelection。
 */
export function useFocusedRegionData() {
  const ctx = useContext(EditorBlockRegistryContext);
  if (!ctx) {
    throw new Error(
      'useFocusedRegionData must be used within EditorBlockRegistryProvider',
    );
  }
  return {
    focusedData: ctx.focusedData,
    focusedSelection: ctx.focusedSelection,
    focusedEnrichedState: ctx.focusedEnrichedState,
  };
}

/**
 * 获取注册表 context（用于 block 注册/注销）。
 * Block 组件用此 hook 注册自己。
 */
export function useBlockRegistry(): EditorBlockRegistryContextValue {
  const ctx = useContext(EditorBlockRegistryContext);
  if (!ctx) {
    throw new Error(
      'useBlockRegistry must be used within EditorBlockRegistryProvider',
    );
  }
  return ctx;
}

export function useWidgetRegistry(): WidgetRegistry {
  return useBlockRegistryActions().widgetRegistry;
}

/** Commands and live reads for event handlers, without subscribing to focus data. */
export function useBlockRegistryActions(): EditorBlockRegistryActions {
  const ctx = useContext(EditorBlockRegistryActionsContext);
  if (!ctx) {
    throw new Error(
      'useBlockRegistryActions must be used within EditorBlockRegistryProvider',
    );
  }
  return ctx;
}

/** Render only when focus enters, leaves or moves within the requested scope. */
export function useFocusedRegionId(matches: (id: string) => boolean) {
  const registry = useBlockRegistryActions();
  return useSyncExternalStore(registry.subscribeFocus, () => {
    const id = registry.focusedId;
    return id !== null && matches(id) ? id : null;
  });
}

export function useRegionHasSelectedText(id: string | null) {
  const selectedText = useContext(SelectedTextContext);
  return (
    useBlockRenderValue(id === null ? null : selectedText, id ?? '') === true
  );
}

export function useIsRegionFocused(id: string) {
  return useBlockRenderValue(useContext(FocusedRegionContext), id) === true;
}
