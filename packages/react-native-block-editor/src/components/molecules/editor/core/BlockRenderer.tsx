/**
 * BlockRenderer — 编辑器画布的 block 布局器。
 *
 * 统一渲染所有 block 类型：text / image / video / embed / table。
 * media block 负责光标导航、选中高亮；text block 直接渲染。
 */
import { useMemoizedFn } from 'ahooks';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { AppPressable } from "../../../atoms/ui/AppPressable";
import { colors } from "../../../../themes/appTheme";

import {
  EDITOR_DRAG_HANDLE_GUTTER_WIDTH,
  EDITOR_SELECTION_GUTTER_WIDTH,
} from '../constants';
import { MediaBlockCursor } from '../edit/MediaBlockCursor';
import { EDITOR_BLOCK_MIN_HEIGHT } from '../edit/types';
import type { EditorBlock } from '../edit/types';
import { createTextBlock } from '../edit/utils/builder';
import { useSortableDrag } from './SortableBlockList';
import {
  useBlockRegistryActions,
  useFocusedRegionId,
  useRegionHasSelectedText,
} from './context/EditorBlockRegistryContext';
import { useEditorActions } from './context/EditorCommandsContext';
import { useRteEditorUi } from './context/RteEditorUiContext';
import { useOptionalRteHost } from './context/RteHostContext';
import {
  RteWidgetProvider,
  useOptionalRteWidget,
} from './context/RteWidgetContext';
import type { WidgetHostContext } from './registry/types';
import type { BlockInstance } from './runtime/BlockInstance';
import { WidgetRuntimeContextImpl } from './runtime/WidgetRuntimeContext';
import {
  RteParentSelectionAnchor,
  RteSelectionFrame,
  useRteDragSelection,
  useRteSelectionTarget,
} from './selection-menu/RteSelectionFrame';
import { getDefaultSelectionMenu } from './selection-menu/defaultMenu';
import { applyWidgetResize } from './selection-menu/resizeDimensions';
import type { WidgetMenuContext } from './selection-menu/types';
import type { DragHandleScope, FlowSlot } from './sortableBlockTypes';

const DEFAULT_BLOCK_DELETABLE = () => true;
const CURSOR_TOUCH_WIDTH = EDITOR_SELECTION_GUTTER_WIDTH;
const CURSOR_HIT_SLOP = { top: 4, bottom: 4, left: 0, right: 0 };

// ---------------------------------------------------------------------------
// Props — 只有 media block 通用的布局 props
// ---------------------------------------------------------------------------

interface BlockRendererProps {
  instance: BlockInstance<EditorBlock>;
  block: EditorBlock<unknown>;
  flowSlot?: FlowSlot;
  cursorSide?: 'left' | 'right';
  isCursorFocused?: boolean;
  isBlockDeletable?: (block: EditorBlock<unknown>) => boolean;
  isLast?: boolean;
  isSelected: boolean;
  showNestedDragHandle?: boolean;
  fillAvailableHeight?: boolean;
  onFocusCursor?: (blockId: string, side: 'left' | 'right') => void;
  onSelect: (blockId: string, focusedRegionId?: string) => void;
  widgetHost?: Pick<WidgetHostContext, 'host' | 'isEditing' | 'values'>;
}

export function BlockRenderer({
  instance,
  block,
  flowSlot,
  cursorSide,
  isCursorFocused = false,
  isBlockDeletable = DEFAULT_BLOCK_DELETABLE,
  isLast = false,
  isSelected,
  showNestedDragHandle = false,
  fillAvailableHeight = false,
  onFocusCursor,
  onSelect,
  widgetHost,
}: BlockRendererProps) {
  const blockRegistry = useBlockRegistryActions();
  const widgetRegistry = blockRegistry.widgetRegistry;
  const parentWidget = useOptionalRteWidget();
  const drag = useSortableDrag();
  useRteDragSelection(
    block.id,
    block.id,
    block.widgetKey === 'text' && !parentWidget,
  );
  const textRef = useRef<ViewInstance>(null);
  const commands = useEditorActions();
  const { moveBlock, setHasChangesTrue, updateBlock, updateBlocks, getBlock } =
    commands;
  const canDeleteBlock = useMemoizedFn(
    (blockId: string) => block.id !== blockId || isBlockDeletable(block),
  );
  const showCursor = isCursorFocused && cursorSide != null && !isSelected;
  const widgetDefinition = widgetRegistry.getByKey(block.widgetKey);
  const WidgetComponent = widgetDefinition?.component;
  const sourceNode = useMemo(
    () => instance.projectNode(block),
    [block, instance, widgetRegistry],
  );
  const deleteRuntimeBlock = useMemoizedFn((blockId: string) => {
    if (!canDeleteBlock(blockId)) return;
    setHasChangesTrue();
    updateBlocks(currentBlocks =>
      currentBlocks.filter(currentBlock => currentBlock.id !== blockId),
    );
  });
  const moveRuntimeBlock = useMemoizedFn((blockId: string, delta: number) =>
    moveBlock(blockId, delta),
  );
  const blockCommands = useMemo(
    () => ({ deleteBlock: deleteRuntimeBlock, moveBlock: moveRuntimeBlock }),
    [deleteRuntimeBlock, moveRuntimeBlock],
  );
  const widgetRuntime = useMemo(
    () =>
      new WidgetRuntimeContextImpl(instance.id, block.widgetKey, blockCommands),
    [instance, block.widgetKey, blockCommands, widgetRegistry],
  );
  const selectBlock = useMemoizedFn(
    (blockId: string, focusedRegionId?: string, explicit = false) => {
      const focusedId = blockRegistry.focusedId;
      const keepsOwnInput =
        block.widgetKey !== 'text' &&
        focusedId !== null &&
        widgetRuntime.containsRegion(focusedId);
      // Native child inputs own their selection; container capture must not overwrite it.
      if (!explicit && !focusedRegionId && keepsOwnInput) return false;
      (widgetHost?.host.onSelect ?? onSelect)(blockId, focusedRegionId);
      return true;
    },
  );
  const getData = useMemoizedFn(() =>
    widgetRuntime.isDisposed ? undefined : instance.getSnapshot().data,
  );
  const updateData = useMemoizedFn(
    (
      updater: (current: unknown) => unknown,
      options?: import('./registry/types').WidgetChangeOptions,
    ): boolean => {
      if (widgetRuntime.isDisposed) return false;
      let found = false;
      setHasChangesTrue();
      updateBlock(
        instance,
        item => {
          found = true;
          const data = updater(item.data);
          return data === item.data ? item : { ...item, data, dirty: true };
        },
        options,
      );
      return found;
    },
  );
  const parentRuntime = parentWidget?.edit?.runtime ?? commands.runtime;
  useLayoutEffect(
    () => parentRuntime?.attachChildRuntime(widgetRuntime),
    [parentRuntime, widgetRuntime],
  );

  useLayoutEffect(() => () => widgetRuntime.dispose(), [widgetRuntime]);

  const { t } = useTranslation();
  const selectionKey = parentWidget
    ? JSON.stringify([...parentWidget.path, block.id])
    : block.id;
  const frameSelected = useRteSelectionTarget(selectionKey, isSelected);
  const insertLine = (after: boolean) => {
    const line = createTextBlock('');
    if (!getBlock(block.id)) return;
    setHasChangesTrue();
    updateBlocks(items => {
      const next = [...items];
      next.splice(
        items.findIndex(item => item.id === block.id) + (after ? 1 : 0),
        0,
        line,
      );
      return next;
    });
    commands.setFocusedBlockId(line.id);
  };
  const menuContentWidth = useOptionalRteHost()?.contentWidth;
  const { LinkDrawer: linkDrawer } = useRteEditorUi();
  const menuContext: WidgetMenuContext = {
    blockId: block.id,
    contentWidth: menuContentWidth,
    t,
    getData,
    getRootBlockInstances: commands.getRootBlockInstances,
    linkDrawer,
    updateData,
    canRemove: canDeleteBlock(block.id),
    remove: () => {
      if (!getData() || !canDeleteBlock(block.id)) return false;
      deleteRuntimeBlock(block.id);
      return true;
    },
    closeMenu: () => {},
    insertLineAbove: () => insertLine(false),
    insertLineBelow: () => insertLine(true),
  };
  // Rows rebuild their host objects on reorder; preserve unchanged widget inputs.
  const editEnvironment = useMemo<WidgetHostContext>(
    () => ({
      isEditing: widgetHost?.isEditing ?? isSelected,
      host: {
        onChangeSelection: widgetHost?.host.onChangeSelection,
        onIndent: widgetHost?.host.onIndent,
        onPaste: widgetHost?.host.onPaste,
        onSelect: selectBlock,
        onSubmitEditing: widgetHost?.host.onSubmitEditing,
        onStopEditing: widgetHost?.host.onStopEditing,
      },
      values: {
        defaultTextStyle: widgetHost?.values.defaultTextStyle,
        singleLine: widgetHost?.values.singleLine,
        placeholder: widgetHost?.values.placeholder,
        placeholderTextColor: widgetHost?.values.placeholderTextColor,
        editingTextBackgroundColor:
          widgetHost?.values.editingTextBackgroundColor,
      },
    }),
    [
      isSelected,
      selectBlock,
      widgetHost?.isEditing,
      widgetHost?.host.onChangeSelection,
      widgetHost?.host.onIndent,
      widgetHost?.host.onPaste,
      widgetHost?.host.onStopEditing,
      widgetHost?.values.defaultTextStyle,
      widgetHost?.host.onSubmitEditing,
      widgetHost?.values.singleLine,
      widgetHost?.values.placeholder,
      widgetHost?.values.placeholderTextColor,
      widgetHost?.values.editingTextBackgroundColor,
    ],
  );
  const [resizeMinHeight, setResizeMinHeight] = useState<number>();
  const widgetContent = useMemo(
    () =>
      WidgetComponent ? (
        <RteWidgetProvider
          value={{
            mode: 'edit',
            edit: {
              data: block.data,
              setResizeMinHeight,
              getData,
              updateData,
              remove: () => blockCommands.deleteBlock(block.id),
              requestSelect: () => selectBlock(block.id),
              runtime: widgetRuntime,
              isSelected: frameSelected,
              environment: editEnvironment,
              flowSlot,
            },
            depth: (parentWidget?.depth ?? -1) + 1,
            isLast,
            node: sourceNode,
            nodeKey: block.id,
            currentBlock: instance,
            path: [...(parentWidget?.path ?? []), block.id],
          }}
        >
          <WidgetComponent
            data={block.data}
            isSelected={frameSelected}
            getData={getData}
            updateData={updateData}
            runtime={widgetRuntime}
          />
        </RteWidgetProvider>
      ) : null,
    [
      WidgetComponent,
      block.data,
      block.id,
      blockCommands,
      instance,
      editEnvironment,
      flowSlot,
      frameSelected,
      getData,
      isLast,
      parentWidget?.depth,
      parentWidget?.path,
      selectBlock,
      sourceNode,
      updateData,
      widgetRuntime,
    ],
  );
  if (!widgetDefinition) return null;

  const isText = block.widgetKey === 'text';
  const controls = widgetDefinition.selectionControls?.(menuContext);
  const resize = widgetDefinition.resize;
  const resizeLayout =
    resize && menuContentWidth && sourceNode
      ? resize.getLayout(sourceNode, menuContentWidth, block.data)
      : undefined;
  // A child document must use its own sortable row, not an inherited drag scope.
  const handleScope =
    (isText || controls?.dragHandle) && (!parentWidget || showNestedDragHandle)
      ? drag
      : undefined;
  const dragHandle = handleScope ? (
    <BlockDragHandle
      runtime={widgetRuntime}
      drag={handleScope}
      selected={!isText && frameSelected}
    />
  ) : null;
  const content = (
    <View
      style={{
        position: 'relative',
        // divider 等比较矮的组件无法撑开高度，导致无法点击左右两边进行删除或者选中操作，暂时对除了text block 都增加高度验证下
        minHeight: isText || resizeLayout ? 0 : EDITOR_BLOCK_MIN_HEIGHT,
        flex: resizeLayout?.height === undefined ? undefined : 1,
        flexGrow: fillAvailableHeight ? 1 : undefined,
      }}
    >
      {/* Block content */}
      {widgetContent}

      {/* Cursor navigation */}
      {showCursor ? <MediaBlockCursor side={cursorSide} /> : null}
    </View>
  );
  const cursorTouchZones = (
    <>
      {/* Left / Right click zone — text block 自带编辑态，不需要光标聚焦 */}
      {/* Keep the complete touch rect outside content, including hitSlop:
          inward overlap steals taps from widget controls near either edge. */}
      {isText
        ? null
        : (['left', 'right'] as const).map(side => {
            // Adjacent cursor zones must not cover the neighbor's resize handles.
            const sibling = flowSlot?.sibling;
            if (
              sibling &&
              (side === 'left'
                ? sibling.offset < 0 &&
                  sibling.offset + sibling.width > -CURSOR_TOUCH_WIDTH
                : sibling.offset >= 0 &&
                  sibling.offset <
                    Number(flowSlot?.style.width) + CURSOR_TOUCH_WIDTH)
            )
              return null;
            return (
              <AppPressable
                key={side}
                accessibilityLabel={`Select ${block.widgetKey} block (${side} side)`}
                hitSlop={CURSOR_HIT_SLOP}
                onPress={() => onFocusCursor?.(block.id, side)}
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  width: CURSOR_TOUCH_WIDTH,
                  [side]: -CURSOR_TOUCH_WIDTH,
                }}
              />
            );
          })}
    </>
  );
  if (isText) {
    if (!parentWidget && !handleScope) return content;
    return (
      <View
        ref={parentWidget ? textRef : undefined}
        collapsable={false}
        style={handleScope ? styles.textBlockWithDragHandle : undefined}
      >
        {content}
        {parentWidget ? (
          <RteParentSelectionAnchor
            active={widgetHost?.isEditing === true}
            anchorRef={textRef}
          />
        ) : null}
        {dragHandle}
      </View>
    );
  }
  return (
    <View
      style={[styles.widgetBlock, fillAvailableHeight && styles.fillHeight]}
    >
      <RteSelectionFrame
        style={fillAvailableHeight ? styles.fillHeight : undefined}
        ownerId={String(parentWidget?.path[0] ?? block.id)}
        selectionKey={selectionKey}
        selected={isSelected}
        onSelect={explicit => selectBlock(block.id, undefined, explicit)}
        context={menuContext}
        menu={widgetDefinition.selectionMenu ?? getDefaultSelectionMenu}
        controls={controls}
        resize={
          resize && resizeLayout && menuContentWidth
            ? {
                layout: resizeLayout,
                direction: resize.direction,
                minWidth: resize.minWidth,
                minHeight: resizeMinHeight,
                maxWidth: menuContentWidth,
                siblingWidth: flowSlot?.sibling?.width,
                onCommit: size =>
                  updateData(data =>
                    applyWidgetResize(resize, data, size, menuContentWidth),
                  ),
              }
            : undefined
        }
      >
        {content}
      </RteSelectionFrame>
      {cursorTouchZones}
      {dragHandle}
    </View>
  );
}

function BlockDragHandle({
  runtime,
  drag,
  selected,
}: {
  runtime: WidgetRuntimeContextImpl;
  drag: DragHandleScope;
  selected: boolean;
}) {
  const { t } = useTranslation();
  const focusedId = useFocusedRegionId(id => runtime.containsRegion(id));
  const hasTextSelection = useRegionHasSelectedText(focusedId);
  const lineColor =
    useOptionalRteHost()?.defaultTextStyle?.color ?? colors.shades[900];
  const visible = selected || focusedId !== null;
  // Drag start blurs the text. Keep its gesture host mounted; box-none
  // excludes new touches without disabling the active native view.
  return drag.wrapHandle(
    <View
      collapsable={false}
      pointerEvents={hasTextSelection ? 'none' : visible ? 'auto' : 'box-none'}
      accessible={visible && !hasTextSelection}
      accessibilityElementsHidden={!visible || hasTextSelection}
      accessibilityRole="button"
      accessibilityLabel={t('event:DragBlock')}
      accessibilityState={{ disabled: drag.disabled }}
      style={styles.dragHandle}
    >
      {visible ? (
        <View style={styles.dragHandleIcon}>
          <View
            style={[styles.dragHandleLine, { backgroundColor: lineColor }]}
          />
          <View
            style={[styles.dragHandleLine, { backgroundColor: lineColor }]}
          />
        </View>
      ) : null}
    </View>,
  );
}

const styles = StyleSheet.create({
  widgetBlock: { position: 'relative' },
  fillHeight: { flexGrow: 1 },
  textBlockWithDragHandle: {
    position: 'relative',
    paddingRight: EDITOR_DRAG_HANDLE_GUTTER_WIDTH,
  },
  dragHandle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: EDITOR_DRAG_HANDLE_GUTTER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandleIcon: {
    width: 16,
    height: 16,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandleLine: {
    width: 16,
    height: 2,
    borderRadius: 1,
  },
});
