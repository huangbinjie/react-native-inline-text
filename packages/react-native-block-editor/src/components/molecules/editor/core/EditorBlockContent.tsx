/**
 * Editable child document sharing its owner's registry, toolbar and history.
 *
 * ## 文件组织
 * - runtime/useBlockKeyboardReceiver.ts: focus-only native input ownership and lifecycle.
 * @author binmax
 * @date 2026-10-21
 */
import { useMemoizedFn } from 'ahooks';
import React, {
  useCallback,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  type LayoutChangeEvent,
  type StyleProp,
  TextInput,
  type TextInputInstance,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

import { AppPressable } from "../../../atoms/ui/AppPressable";
import { logDebug } from "../../../../utils/system/logger";

import type {
  EditorBlock,
  EditorTextBlock,
  EditorTextSelectionRange,
} from '../edit/types';
import { computeBlockInsertion } from '../edit/utils/block-insertion';
import { createTextBlock } from '../edit/utils/builder';
import { useEditorPaste } from '../hooks/useEditorPaste';
import { convertNodeToEditorBlocks } from '../serialization/deserialization';
import { buildBodyJsonFromEditorBlocks } from '../serialization/serialize';
import type { RichTextNode } from '../types';
import { BlockRenderer } from './BlockRenderer';
import { EditorDocumentBlockList } from './EditorBlockRow';
import { EditorDocument } from './EditorDocument';
import {
  adjacentBlockListStyle,
  getAdjacentEditorBlockStyles,
  swapAdjacentEditorPlacements,
} from './adjacentBlockLayout';
import { BlockTransferContext } from './blockTransfer';
import {
  useBlockRegistryActions,
  useFocusedRegionId,
} from './context/EditorBlockRegistryContext';
import {
  EditorCommandsProvider,
  useEditorActions,
} from './context/EditorCommandsContext';
import { RteHostProvider, useRteHost } from './context/RteHostContext';
import { useRteEditContext, useRteWidget } from './context/RteWidgetContext';
import type { BlockInstance } from './runtime/BlockInstance';
import type { ContentInsertionTarget } from './runtime/controllers';
import { useBlockKeyboardReceiver } from './runtime/useBlockKeyboardReceiver';
import { useRteSelectTarget } from './selection-menu/RteSelectionFrame';
import type { SortableDropPlacement } from './sortableBlockTypes';
import { DEFAULT_EDITOR_TEXT_STYLE } from './text/constants';

const NestedDocumentRow = React.memo(function NestedDocumentRow({
  instance,
  index,
  renderRow,
}: {
  instance: BlockInstance<EditorBlock>;
  index: number;
  renderRow: (
    instance: BlockInstance<EditorBlock>,
    block: EditorBlock,
    index: number,
  ) => React.ReactNode;
}) {
  const block = useSyncExternalStore(instance.subscribe, instance.getSnapshot);
  return renderRow(instance, block, index);
});

function withTrailingText(
  blocks: EditorBlock[],
  trailingTextData: WeakSet<EditorTextBlock['data']>,
): EditorBlock[] {
  if (blocks.at(-1)?.widgetKey === 'text') return blocks;
  const trailing = createTextBlock('');
  trailingTextData.add(trailing.data);
  return [...blocks, trailing];
}

export function EditorBlockContent({
  ref,
  singleLine,
  onSubmitEditing,
  id,
  focusKey = id,
  nodes,
  defaultTextStyle: localTextStyle,
  placeholder,
  placeholderTextColor,
  editingTextBackgroundColor,
  backgroundContainerStyle,
  style,
  onChange,
  onFocus,
  sortable,
  inheritContentWidth,
  fillSingleBlock = false,
}: {
  id: string;
  ref?: React.Ref<{ focus(): void }>;
  /** Keep text on one line and submit instead of splitting the block. */
  singleLine?: boolean;
  onSubmitEditing?: () => void;
  focusKey?: string;
  nodes: RichTextNode[];
  defaultTextStyle?: TextStyle;
  /** Native hint on the first text row. Never included in the document. */
  placeholder?: string;
  placeholderTextColor?: TextStyle['color'];
  /** Optional host-provided background for active nested text inputs. */
  editingTextBackgroundColor?: string | null;
  /** Size the background tap surface independently of the document layout. */
  backgroundContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  onChange(
    nodes: RichTextNode[],
    options: import('./registry/types').WidgetChangeOptions,
  ): void;
  onFocus?: () => void;
  /** Defined for sortable child documents. Only the visible pane participates. */
  sortable?: boolean;
  /** A single-child wrapper can preserve its parent's sizing constraint. */
  inheritContentWidth?: boolean;
  /** Let a single block use the vertical space supplied by its parent. */
  fillSingleBlock?: boolean;
}) {
  const registry = useBlockRegistryActions();
  const widgets = registry.widgetRegistry;
  const parentActions = useEditorActions();
  const parent = useRteEditContext<unknown>();
  const widget = useRteWidget();
  const transfer = useContext(BlockTransferContext);
  const registerTransfer = transfer?.register;
  const ownerId = parent.runtime.blockId;
  const isSortableDocument = sortable !== undefined;
  const canSort =
    isSortableDocument && widget.path.length === 1 && transfer !== null;
  const selectTarget = useRteSelectTarget();
  const host = useRteHost();
  const defaultTextStyle = localTextStyle ?? host.defaultTextStyle;
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const contentWidth = inheritContentWidth
    ? host.contentWidth
    : (measuredWidth ?? host.contentWidth);
  const inheritedFlowSlot = inheritContentWidth ? parent.flowSlot : undefined;
  const contentHost = useMemo(
    () => ({ ...host, contentWidth, defaultTextStyle }),
    [host, contentWidth, defaultTextStyle],
  );
  const blockInputId = `${focusKey}/block-input`;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const signature = JSON.stringify(nodes);
  // Keep automatic input rows out of layout and wire data until the user edits them.
  // Track data so identity survives the local block-id remapping below.
  const [trailingTextData] = useState(
    () => new WeakSet<EditorTextBlock['data']>(),
  );
  const decode = () => {
    const blocks = nodes.flatMap(node =>
      convertNodeToEditorBlocks(node, widgets),
    );
    const last = blocks.at(-1);
    if (
      isSortableDocument &&
      last?.widgetKey === 'text' &&
      (blocks.length === 1 || blocks.at(-2)?.widgetKey !== 'text')
    ) {
      const text = last as EditorTextBlock;
      // Older App versions serialized the empty row created after an insertion.
      if (
        text.data.text === '' &&
        !text.data.runs?.length &&
        widgets.getByKey('text')?.textBlocks?.isEmptyPlaceholder?.(text)
      )
        trailingTextData.add(text.data);
    }
    return withTrailingText(blocks, trailingTextData);
  };
  const [snapshot, setSnapshot] = useState(() => ({
    signature,
    published: null as string | null,
    revision: 0,
    restore: null as {
      id: string;
      selection: EditorTextSelectionRange | null;
    } | null,
    blocks: decode().map((block, index) => ({
      ...block,
      id: `${id}-${index}`,
    })),
  }));
  const current = useRef(snapshot);
  const getRegistry = useMemoizedFn(() => widgets);
  const [document] = useState(
    () => new EditorDocument(snapshot.blocks, getRegistry),
  );
  const [renderRevision, setRenderRevision] = useState(snapshot.revision);
  const layoutBlocks = useSyncExternalStore(
    document.subscribeLayout,
    document.getLayoutBlocks,
  );
  const instances = document.getOrder();
  useLayoutEffect(document.attach, [document]);
  const alive = useRef(true);
  if (snapshot.signature !== signature) {
    if (snapshot.published === signature) {
      // The owner echoed our publication; retain mounted inputs and selection.
      setSnapshot({ ...snapshot, signature, published: null });
    } else {
      const focusedId = registry.focusedId;
      const hasBlockInputFocus = focusedId === blockInputId;
      const oldFocusId = hasBlockInputFocus ? selectedId : focusedId;
      const oldFocusIndex = snapshot.blocks.findIndex(
        block => block.id === oldFocusId,
      );
      const blocks = decode().map((block, index) => ({
        ...block,
        id:
          snapshot.blocks[index]?.widgetKey === block.widgetKey
            ? snapshot.blocks[index].id
            : block.id,
      }));
      const targetIndex = Math.min(oldFocusIndex, blocks.length - 1);
      const keepsAtomic =
        hasBlockInputFocus && blocks[targetIndex]?.id === selectedId;
      const target =
        oldFocusIndex >= 0 && !keepsAtomic
          ? blocks.find(
              (block, index) =>
                index >= targetIndex && block.widgetKey === 'text',
            )
          : undefined;
      const restore = target
        ? {
            id: target.id,
            selection: focusedId
              ? (registry.getRegion(focusedId)?.getSelection() ?? null)
              : null,
          }
        : null;
      const next = {
        signature,
        published: null,
        blocks,
        revision: snapshot.revision + 1,
        restore,
      };
      setSnapshot(next);
    }
  }

  const positions = useRef(new Map<string, number>());
  const blockInputRef = useRef<TextInputInstance>(null);
  const adjacentStyles = useMemo(
    () => getAdjacentEditorBlockStyles(layoutBlocks, widgets, contentWidth),
    [layoutBlocks, widgets, contentWidth],
  );
  const [blockInput, setBlockInput] = useState<{
    blockId: string;
    sourceId?: string;
    top: number;
  } | null>(null);
  const isDeletable = parentActions.isBlockDeletable ?? (() => true);
  useLayoutEffect(() => {
    current.current = snapshot;
    document.replace(snapshot.blocks);
    setRenderRevision(snapshot.revision);
  }, [document, snapshot]);

  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const selectChild = useMemoizedFn((blockId: string) =>
    selectTarget?.(
      String(widget.path[0]),
      JSON.stringify([...widget.path, blockId]),
    ),
  );
  const select = useMemoizedFn((blockId: string, focusedRegionId?: string) => {
    const block = current.current.blocks.find(item => item.id === blockId);
    if (!block) return;
    onFocus?.();
    setSelectedId(blockId);
    const directSelection =
      !focusedRegionId ||
      focusedRegionId === blockInputId ||
      current.current.blocks.some(item => item.id === focusedRegionId);
    const inputId =
      focusedRegionId ??
      registry.focusedId ??
      (isSortableDocument ? blockInputId : undefined);
    parent.environment.host.onSelect(
      parent.runtime.blockId,
      block.widgetKey === 'text' ? blockId : inputId,
    );
    if (directSelection) selectChild(blockId);
    if (
      directSelection &&
      block.widgetKey !== 'text' &&
      inputId &&
      registry.getRegion(inputId)
    ) {
      const sourceId =
        inputId === blockInputId ? blockInput?.sourceId : inputId;
      const blockIndex = current.current.blocks.indexOf(block);
      const source =
        current.current.blocks.find(
          item => item.id === sourceId && item.widgetKey === 'text',
        ) ??
        current.current.blocks.find(
          (item, index) => index > blockIndex && item.widgetKey === 'text',
        );
      setBlockInput({
        blockId,
        sourceId: source?.id,
        top: positions.current.get(blockId) ?? 0,
      });
      if (!isSortableDocument) registry.getRegion(blockInputId)?.focus?.();
    }
  });
  const focus = useMemoizedFn(
    (blockId: string, selection?: EditorTextSelectionRange | null) => {
      const block = current.current.blocks.find(item => item.id === blockId);
      if (!alive.current || !block) return;
      if (block.widgetKey !== 'text') {
        select(blockId, blockInputId);
        return;
      }
      select(blockId, blockId);
      registry.setFocusedId(blockId);
      const focusController = () => {
        const controller = registry.getRegion(blockId);
        if (!alive.current || !controller) return;
        controller.focus?.();
        if (selection) {
          const length = Math.max(controller.getData().text.length, 1);
          const next = {
            start: Math.min(selection.start, length),
            end: Math.min(selection.end, length),
          };
          controller.setSelection(next);
          controller.getNativeInput?.()?.setSelection(next);
        }
      };
      if (registry.getRegion(blockId)) focusController();
      else requestAnimationFrame(focusController);
    },
  );
  useLayoutEffect(() => {
    const target = snapshot.restore;
    if (target) focus(target.id, target.selection);
  }, [snapshot.restore, focus]);

  const updateBlocks = useMemoizedFn(
    (
      updater: (blocks: EditorBlock[]) => EditorBlock[],
      options?: { coalesce?: 'none' | 'text'; skipHistory?: boolean },
    ) => {
      if (!alive.current) return;
      const previous = current.current;
      const updated = updater(previous.blocks);
      if (updated === previous.blocks) return;
      const blocks = withTrailingText(updated, trailingTextData);
      const children: RichTextNode[] = JSON.parse(
        buildBodyJsonFromEditorBlocks(
          blocks.filter(
            block => !trailingTextData.has((block as EditorTextBlock).data),
          ),
          widgets,
        ),
      ).root.children;
      // `signature` tracks received props, which may project away the local
      // trailing input. Publishing must not make unchanged props look external.
      const next = { ...previous, published: JSON.stringify(children), blocks };
      current.current = next;
      document.replace(blocks, options?.coalesce === 'text');
      setSnapshot(next);
      onChange(children, {
        coalesce: options?.coalesce ?? 'none',
        skipHistory: options?.skipHistory,
      });
    },
  );
  const remove = useMemoizedFn((blockId: string, restoreInputId?: string) => {
    const blocks = current.current.blocks;
    const index = blocks.findIndex(block => block.id === blockId);
    if (index < 0 || !isDeletable(blocks[index])) return false;
    updateBlocks(items => items.filter(block => block.id !== blockId));
    const target = restoreInputId
      ? current.current.blocks.find(block => block.id === restoreInputId)
      : current.current.blocks[Math.max(0, index - 1)];
    if (target?.widgetKey === 'text') focus(target.id);
    return true;
  });
  const captureInsertionTarget = useMemoizedFn(
    (
      blockId: string,
      selection: EditorTextSelectionRange | null,
    ): ContentInsertionTarget | null => {
      const captured = current.current.blocks.find(
        block => block.id === blockId,
      );
      if (!captured) return null;
      const revision = current.current.revision;
      const position = current.current.blocks.findIndex(
        block => block.id === blockId,
      );
      return {
        restoreFocus: () => {
          if (current.current.revision === revision) focus(blockId, selection);
        },
        restoreFocusAfterHistory: () => {
          registry
            .getRegion(blockInputId)
            ?.restoreContentFocus?.(position, selection);
        },
        insertBlocks: (inserted, options = {}) => {
          if (
            !alive.current ||
            current.current.revision !== revision ||
            !current.current.blocks.some(block => block.id === blockId)
          )
            return;
          const result = computeBlockInsertion(
            current.current.blocks,
            blockId,
            blockId,
            selection,
            inserted,
            isSortableDocument
              ? { ...options, ensureTrailingTextBlock: false }
              : options,
          );
          const blocks = withTrailingText(result.blocks, trailingTextData);
          let nextId = result.nextEditingId;
          if (!nextId && options.focusTrailingTextBlock) {
            const insertionIndex = blocks.findIndex(
              block => block.id === inserted.at(-1)?.id,
            );
            if (insertionIndex >= 0) {
              const following = blocks[insertionIndex + 1];
              if (following?.widgetKey === 'text') nextId = following.id;
              else {
                const trailing = createTextBlock('');
                if (isSortableDocument) trailingTextData.add(trailing.data);
                blocks.splice(insertionIndex + 1, 0, trailing);
                nextId = trailing.id;
              }
            }
          }
          // A paste may split a mounted paragraph. Its uncontrolled native value
          // must receive the shortened prefix before focus moves to the suffix.
          for (const block of blocks) {
            const previous = current.current.blocks.find(
              item => item.id === block.id,
            );
            if (
              block.widgetKey === 'text' &&
              previous &&
              previous.data !== block.data
            ) {
              const controller = registry.getRegion(block.id);

              controller?.replaceDocument?.((block as EditorTextBlock).data);
            }
          }
          logDebug('Editor/Content', 'Insert into content scope', {
            scopeId: id,
            blockId,
            inserted: inserted.map(block => block.widgetKey),
            revision,
          });
          updateBlocks(() => blocks);
          const insertedId = inserted.at(-1)?.id;
          if (options.selectInsertedBlock && insertedId) {
            registry.setFocusedId(null);
            setSelectedId(insertedId);
            selectChild(insertedId);
            return;
          }
          const next = nextId ?? blocks.at(-1)?.id;
          if (next) focus(next, result.nextSelection ?? { start: 0, end: 0 });
        },
      };
    },
  );
  const { handlePasteHtml } = useEditorPaste(
    {
      widgetRegistry: widgets,
      getActiveEditingBlockId: () => registry.focusedId,
      insertBlocks: inserted => {
        const blockId = registry.focusedId;
        if (!blockId) return;
        captureInsertionTarget(
          blockId,
          registry.getRegion(blockId)?.getSelection() ?? null,
        )?.insertBlocks(inserted, {
          ensureTrailingTextBlock: true,
          focusTrailingTextBlock: true,
        });
      },
    },
    DEFAULT_EDITOR_TEXT_STYLE,
  );
  const setFocusedBlockId = useMemoizedFn((blockId: string | null) => {
    if (blockId) focus(blockId);
    else registry.setFocusedId(null);
  });
  const deleteSelectedBlock = useMemoizedFn(() => {
    const target = selectedId ?? registry.focusedId;
    if (target) remove(target);
  });
  const moveBlock = useMemoizedFn(
    (blockId: string, delta: number, drop?: SortableDropPlacement) =>
      updateBlocks(items => {
        const from = items.findIndex(block => block.id === blockId);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= items.length) return items;
        const next = [...items];
        if (drop?.swapPlacement && next[to]?.id === drop.id) {
          [next[from], next[to]] = swapAdjacentEditorPlacements(
            next[from],
            next[to],
            widgets,
          );
        }
        next.splice(to, 0, ...next.splice(from, 1));
        return next;
      }),
  );
  const isTrailingText = (block: EditorBlock) =>
    trailingTextData.has((block as EditorTextBlock).data);
  const canDrag = useMemoizedFn(
    (block: EditorBlock) => !isTrailingText(block) && isDeletable(block),
  );
  const getTransferBlocks = useMemoizedFn(() =>
    current.current.blocks.filter(block => !isTrailingText(block)),
  );
  const replaceTransferBlocks = useMemoizedFn((blocks: EditorBlock[]) =>
    updateBlocks(() => blocks),
  );
  useLayoutEffect(() => {
    if (canSort && sortable)
      return registerTransfer?.(id, {
        ownerId,
        getBlocks: getTransferBlocks,
        replaceBlocks: replaceTransferBlocks,
        focus,
        canMove: canDrag,
      });
  }, [
    canSort,
    sortable,
    registerTransfer,
    id,
    ownerId,
    getTransferBlocks,
    replaceTransferBlocks,
    focus,
    canDrag,
  ]);
  const rememberPosition = useMemoizedFn(
    (blockId: string, event: LayoutChangeEvent) => {
      positions.current.set(blockId, event.nativeEvent.layout.y);
    },
  );
  const focusNonTextBlock = useMemoizedFn(
    (blockId: string, _side: 'left' | 'right', sourceTextBlockId?: string) => {
      const source = current.current.blocks.find(
        block => block.id === sourceTextBlockId,
      );
      if (!source || source.widgetKey !== 'text') {
        select(blockId, registry.focusedId ?? undefined);
        return;
      }
      logDebug('Editor/Content', 'Adjacent block selection', {
        scopeId: id,
        blockId,
        inputId: source.id,
        selectedId,
      });
      const { text, runs } = (source as EditorTextBlock).data;
      if (selectedId === blockId) {
        remove(blockId, source.id);
      } else if (
        isSortableDocument &&
        text.length === 0 &&
        runs.length === 0 &&
        !isTrailingText(source) &&
        remove(source.id)
      ) {
        focus(blockId);
      } else {
        select(blockId, source.id);
      }
      return true;
    },
  );
  const captureBlockInput = useMemoizedFn(() =>
    blockInput ? captureInsertionTarget(blockInput.blockId, null) : null,
  );
  const deleteBlockInput = useMemoizedFn(() => {
    if (blockInput) remove(blockInput.blockId, blockInput.sourceId);
  });
  const restoreContentFocus = useMemoizedFn(
    (position: number, selection: EditorTextSelectionRange | null) => {
      const start = Math.min(position, current.current.blocks.length - 1);
      const block = current.current.blocks.find(
        (item, index) => index >= start && item.widgetKey === 'text',
      );
      if (block) focus(block.id, selection);
    },
  );
  useImperativeHandle(ref, () => ({
    focus: () => restoreContentFocus(0, { start: 0, end: 0 }),
  }), [restoreContentFocus]);
  const receiver = useBlockKeyboardReceiver(
    blockInputId,
    parent.runtime,
    blockInputRef,
    deleteBlockInput,
    captureBlockInput,
    restoreContentFocus,
  );
  useLayoutEffect(() => {
    if (isSortableDocument && blockInput) receiver.focus?.();
  }, [blockInput, isSortableDocument, receiver]);
  const insertAtBlockInput = useMemoizedFn((text: string) => {
    if (!blockInput) return;
    if (!isSortableDocument) {
      captureInsertionTarget(blockInput.blockId, null)?.insertBlocks(
        [createTextBlock(text)],
        { ensureTrailingTextBlock: true },
      );
      return;
    }
    const blocks = current.current.blocks;
    const index = blocks.findIndex(block => block.id === blockInput.blockId);
    if (index < 0) return;
    const at = index + 1;
    const following = blocks[at];
    const suffix = following && isTrailingText(following) ? at + 1 : at;
    const line = createTextBlock(text);
    updateBlocks(() => [...blocks.slice(0, at), line, ...blocks.slice(suffix)]);
    focus(line.id, { start: text.length, end: text.length });
  });
  const updateBlock = useMemoizedFn<
    NonNullable<
      import('./context/EditorCommandsContext').EditorCommandsContextValue['updateBlock']
    >
  >((instance, updater, options) => {
    if (!document.has(instance)) return;
    const previous = instance.getSnapshot();
    const next = updater(previous);
    if (previous === next) return;
    updateBlocks(
      blocks => blocks.map(block => (block === previous ? next : block)),
      options,
    );
  });
  const getBlocks = useMemoizedFn(() => current.current.blocks);
  const focusedBlockId = useFocusedRegionId(
    id => id === blockInputId || document.getBlock(id) !== undefined,
  );
  const focusCursor = useMemoizedFn((blockId: string) =>
    select(blockId, registry.focusedId ?? undefined),
  );
  const paste = useMemoizedFn((blockId: string, event: unknown) =>
    handlePasteHtml(blockId, event as Parameters<typeof handlePasteHtml>[1]),
  );
  const value = useMemo(
    () => ({
      ...parentActions,
      runtime: parent.runtime,
      getBlocks,
      getBlock: document.getBlock,
      blocks: layoutBlocks,
      updateBlocks,
      updateBlock,
      focusedBlockId,
      setFocusedBlockId,
      deleteSelectedBlock,
      moveBlock,
      captureInsertionTarget,
      focusNonTextBlock,
    }),
    [
      parentActions,
      parent.runtime,
      getBlocks,
      document,
      layoutBlocks,
      updateBlocks,
      updateBlock,
      focusedBlockId,
      setFocusedBlockId,
      deleteSelectedBlock,
      moveBlock,
      captureInsertionTarget,
      focusNonTextBlock,
    ],
  );
  const renderRow = useMemoizedFn(
    (
      instance: BlockInstance<EditorBlock>,
      block: EditorBlock,
      index: number,
    ) => (
      <View
        key={`${block.id}-${renderRevision}`}
        style={[
          fillSingleBlock && index === 0 && fillHeightStyle,
          !canSort && adjacentStyles.size
            ? (adjacentStyles.get(block.id)?.style ?? { width: '100%' })
            : undefined,
          !canSort &&
            block.id === selectedId &&
            widgets.getByKey(block.widgetKey)?.resize && { zIndex: 1 },
          snapshot.blocks.length > 1 &&
          isTrailingText(block) &&
          registry.focusedId !== block.id
            ? { height: 0, overflow: 'hidden' }
            : undefined,
        ]}
        onLayout={
          canSort ? undefined : event => rememberPosition(block.id, event)
        }
      >
        <BlockRenderer
          instance={instance}
          block={block}
          fillAvailableHeight={fillSingleBlock && index === 0}
          flowSlot={adjacentStyles.get(block.id) ?? inheritedFlowSlot}
          isSelected={block.id === selectedId}
          isLast={index === snapshot.blocks.length - 1}
          isBlockDeletable={isDeletable}
          showNestedDragHandle={canSort && sortable && canDrag(block)}
          onSelect={select}
          onFocusCursor={focusCursor}
          widgetHost={{
            isEditing:
              block.widgetKey === 'text' && registry.focusedId === block.id,
            host: {
              onSelect: select,
              onChangeSelection: parent.environment.host.onChangeSelection,
              onStopEditing: parent.environment.host.onStopEditing,
              onPaste: paste,
              onSubmitEditing,
            },
            values: {
              defaultTextStyle,
              singleLine,
              placeholder: index === 0 ? placeholder : undefined,
              placeholderTextColor: index === 0 ? placeholderTextColor : undefined,
              editingTextBackgroundColor,
            },
          }}
        />
      </View>
    ),
  );
  const renderVisualRow = useCallback(
    (instance: BlockInstance<EditorBlock>, block: EditorBlock, index: number) =>
      renderRow(instance, block, index),
    [
      renderRow,
      renderRevision,
      layoutBlocks,
      fillSingleBlock,
      adjacentStyles,
      inheritedFlowSlot,
      canSort,
      sortable,
      selectedId,
      focusedBlockId,
      defaultTextStyle,
      singleLine,
      onSubmitEditing,
      placeholder,
      placeholderTextColor,
      editingTextBackgroundColor,
      widgets,
    ],
  );
  const renderInstanceRow = useCallback(
    (instance: BlockInstance<EditorBlock>, index: number) => (
      <NestedDocumentRow
        key={instance.id}
        instance={instance}
        index={index}
        renderRow={renderVisualRow}
      />
    ),
    [renderVisualRow],
  );
  const getFlowSlot = useCallback(
    (instance: BlockInstance<EditorBlock>) => adjacentStyles.get(instance.id),
    [adjacentStyles],
  );
  const canDragInstance = useMemoizedFn(
    (instance: BlockInstance<EditorBlock>) => canDrag(instance.getSnapshot()),
  );
  const getItemStyle = useCallback(
    (instance: BlockInstance<EditorBlock>) =>
      fillSingleBlock && instance.id === layoutBlocks[0]?.id
        ? fillHeightStyle
        : undefined,
    [fillSingleBlock, layoutBlocks],
  );
  const handleOnly = useCallback(
    (instance: BlockInstance<EditorBlock>) =>
      instance.getSnapshot().widgetKey === 'text' || parent.isSelected,
    [parent.isSelected],
  );
  const transferList = useMemo(
    () => ({
      id,
      ownerId,
      active: sortable,
      itemIds: layoutBlocks
        .filter(block => !trailingTextData.has((block as EditorTextBlock).data))
        .map(block => block.id),
    }),
    [id, ownerId, sortable, layoutBlocks, trailingTextData],
  );
  const background = (
    <AppPressable
      accessible={false}
      pressedOpacity={1}
      testID={`${id}-background`}
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      }}
      onPress={() => focus(current.current.blocks.at(-1)!.id)}
    />
  );
  const content = (
    <View
      testID={id}
      style={[
        fillSingleBlock && fillHeightStyle,
        !canSort && style,
        !canSort && adjacentStyles.size ? adjacentBlockListStyle : undefined,
      ]}
      onLayout={event => {
        const width = event.nativeEvent.layout.width;
        // Folded regions can report zero; retain their layout until visible.
        if (width > 0) setMeasuredWidth(width);
      }}
    >
      {!backgroundContainerStyle && background}
      {canSort ? (
        <EditorDocumentBlockList
          data={instances}
          layout={adjacentStyles.size ? 'flow' : 'list'}
          getFlowSlot={getFlowSlot}
          getItemStyle={fillSingleBlock ? getItemStyle : undefined}
          disabled={!sortable}
          style={[style, fillSingleBlock && fillHeightStyle]}
          transferList={transferList}
          canDrag={canDragInstance}
          canTransfer={canDragInstance}
          handleOnly={handleOnly}
          renderIndexedItem={renderInstanceRow}
          onItemLayout={rememberPosition}
          onDrop={moveBlock}
          onDragEnd={focus}
        />
      ) : (
        instances.map(renderInstanceRow)
      )}
      <TextInput
        ref={blockInputRef}
        testID={blockInputId}
        value=""
        multiline={false}
        submitBehavior="submit"
        style={{
          position: 'absolute',
          top: blockInput?.top ?? 0,
          width: 1,
          height: 1,
          opacity: 0,
        }}
        onFocus={() => {
          // The receiver claims registry focus before calling native focus.
          // A delayed event from a previous column must not change selection.
          if (registry.focusedId !== blockInputId) return;
          parent.environment.host.onSelect(
            parent.runtime.blockId,
            blockInputId,
          );
          if (isSortableDocument && blockInput) selectChild(blockInput.blockId);
        }}
        onBlur={() => {
          if (registry.focusedId === blockInputId) registry.setFocusedId(null);
        }}
        onKeyPress={event => {
          if (event.nativeEvent.key === 'Backspace') deleteBlockInput();
        }}
        onChangeText={text => {
          if (text) insertAtBlockInput(text);
        }}
        onSubmitEditing={() => insertAtBlockInput('')}
      />
    </View>
  );
  return (
    <RteHostProvider value={contentHost}>
      <EditorCommandsProvider value={value}>
        {backgroundContainerStyle ? (
          <View testID={`${id}-tap-surface`} style={backgroundContainerStyle}>
            {background}
            {content}
          </View>
        ) : (
          content
        )}
      </EditorCommandsProvider>
    </RteHostProvider>
  );
}

const fillHeightStyle = { flexGrow: 1 } as const;
