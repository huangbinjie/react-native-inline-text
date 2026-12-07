/**
 * Selection border, corner controls and explicit menu trigger shared by blocks and items.
 * @author Bin Huang
 * @date 2026-10-30
 */
import { useMemoizedFn } from 'ahooks';
import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import EditIcon from "../../../../../assets/svgs/icons/editor/pencil_line.svg";
import DragIcon from "../../../../../assets/svgs/icons/system/dot_grid_fill.svg";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { colors } from "../../../../../themes/appTheme";

import { useRteError } from '../../RteErrorProvider';
import { useRtePresentDrawer } from '../../RtePortal';
import { EDITOR_BLOCK_SELECTION_BORDER } from '../../constants';
import type { ScrollablePopoverRef } from '../../hooks/useScrollPopoverIntoView';
import { useSortableDrag } from '../SortableBlockList';
import {
  type BlockRenderState,
  useBlockRenderState,
  useBlockRenderValue,
} from '../context/BlockRenderState';
import { useOptionalRteWidget } from '../context/RteWidgetContext';
import type { DragHandleScope } from '../sortableBlockTypes';
import {
  RteResizeHandles,
  type RteResizeHandlesProps,
} from './RteResizeHandles';
import { WidgetContextMenuOverlay } from './WidgetContextMenuOverlay';
import type { MenuAnchorRect } from './contextMenuLayout';
import type {
  WidgetCornerControl,
  WidgetMenuContext,
  WidgetMenuItem,
  WidgetResizeFrameLayout,
  WidgetSelectionControls,
} from './types';
import { WIDGET_CONTROL } from './types';

const BORDER_WIDTH = EDITOR_BLOCK_SELECTION_BORDER.borderWidth;
const CONTROL_SIZE = 28;

type ParentSelection = {
  anchorRef: React.RefObject<ViewInstance | null>;
  select(): void;
};
type ParentFrame = {
  selectionKey: string;
  select(): void;
  dragSelectionOwner?: DragHandleScope['reserveSelection'];
};
const ParentFrameContext = createContext<ParentFrame | null>(null);
type SelectTarget = (ownerId: string, key: string) => void;
type SelectionRemoval = Pick<WidgetMenuContext, 'canRemove' | 'remove'>;

const SelectTargetContext = createContext<{
  select: SelectTarget;
  selectForDrag: SelectTarget;
  onBlurInput?: () => void;
  registerMenu(
    key: string,
    open: (() => void) | undefined,
    removal: SelectionRemoval,
  ): () => void;
  registerParent(target: ParentSelection): () => void;
  scrollRef?: React.RefObject<ScrollablePopoverRef | null>;
  scrollOffsetRef?: React.RefObject<number>;
} | null>(null);
type SelectionTarget = { active: boolean; menuTarget: boolean };
const SelectionKeyContext =
  createContext<BlockRenderState<SelectionTarget> | null>(null);
const MenuKeyContext = createContext<string | null>(null);
const SelectionContext = createContext<{
  edit?: () => void;
  removal?: SelectionRemoval;
  parent: ParentSelection | null;
} | null>(null);

export function RteSelectionProvider({
  children,
  focusedBlockId,
  cursorBlockId,
  scrollRef,
  scrollOffsetRef,
  onBlurInput,
  onSelectBlock,
}: React.PropsWithChildren<{
  focusedBlockId: string | null;
  cursorBlockId?: string | null;
  scrollRef?: React.RefObject<ScrollablePopoverRef | null>;
  scrollOffsetRef?: React.RefObject<number>;
  onBlurInput?: () => void;
  onSelectBlock?: (ownerId: string) => void;
}>) {
  const [target, setTarget] = useState<{
    ownerId: string | null;
    key: string | null;
  }>({ ownerId: focusedBlockId, key: focusedBlockId });
  if (target.ownerId !== focusedBlockId)
    setTarget({ ownerId: focusedBlockId, key: focusedBlockId });
  const [menuAction, setMenuAction] = useState<{
    key: string;
    open: (() => void) | undefined;
    removal: SelectionRemoval;
  } | null>(null);
  const [parent, setParent] = useState<ParentSelection | null>(null);
  const registerParent = useCallback((target: ParentSelection) => {
    setParent(target);
    return () => setParent(current => (current === target ? null : current));
  }, []);
  const key = target.ownerId === focusedBlockId ? target.key : focusedBlockId;
  const menuKey = key ?? cursorBlockId ?? null;
  const selectionByKey = useMemo(() => {
    const entries = new Map<string, SelectionTarget>();
    if (key) entries.set(key, { active: true, menuTarget: menuKey === key });
    if (menuKey && menuKey !== key)
      entries.set(menuKey, { active: false, menuTarget: true });
    return entries;
  }, [key, menuKey]);
  const selectionState = useBlockRenderState(selectionByKey);
  const registerMenu = useCallback(
    (
      key: string,
      open: (() => void) | undefined,
      removal: SelectionRemoval,
    ) => {
      const action = { key, open, removal };
      setMenuAction(action);
      return () =>
        setMenuAction(current => (current === action ? null : current));
    },
    [],
  );
  const select = useCallback(
    (ownerId: string, key: string) => setTarget({ ownerId, key }),
    [],
  );
  const selectForDrag = useMemoizedFn((ownerId: string, key: string) => {
    onSelectBlock?.(ownerId);
    select(ownerId, key);
  });
  const selectionActions = useMemo(
    () => ({
      select,
      selectForDrag,
      onBlurInput,
      registerMenu,
      registerParent,
      scrollRef,
      scrollOffsetRef,
    }),
    [
      select,
      selectForDrag,
      onBlurInput,
      registerMenu,
      registerParent,
      scrollRef,
      scrollOffsetRef,
    ],
  );
  const action = menuAction?.key === menuKey ? menuAction : undefined;
  const edit = action?.open;
  const removal = action?.removal;
  const value = useMemo(
    () => ({ parent, edit, removal }),
    [parent, edit, removal],
  );
  return (
    <SelectTargetContext.Provider value={selectionActions}>
      <SelectionKeyContext.Provider value={selectionState}>
        <MenuKeyContext.Provider value={menuKey}>
          <SelectionContext.Provider value={value}>
            {children}
          </SelectionContext.Provider>
        </MenuKeyContext.Provider>
      </SelectionKeyContext.Provider>
    </SelectTargetContext.Provider>
  );
}

export function useRteSelectionMenu() {
  return useContext(SelectionContext)?.edit;
}

/** Release both the active region and the editor's keyboard receiver before a menu opens. */
export function useRteBlurMenuInput() {
  return useContext(SelectTargetContext)?.onBlurInput;
}

/** The selected block/item owns deletion, including nested targets without input. */
export function useRteSelectionRemoval() {
  return useContext(SelectionContext)?.removal;
}

export function useRteSelectTarget() {
  return useContext(SelectTargetContext)?.select;
}

export function useRteSelectionTarget(key: string, selected: boolean) {
  const store = useContext(SelectionKeyContext);
  const target = useBlockRenderValue(store, key);
  return store ? target?.active === true : selected;
}

/** Bind only the owning frame of each sortable scope, never an ordinary descendant. */
export function useRteDragSelection(
  ownerId: string,
  key: string,
  enabled = true,
) {
  const reserveSelection = useSortableDrag()?.reserveSelection;
  const parentOwner = useContext(ParentFrameContext)?.dragSelectionOwner;
  const selectForDrag = useContext(SelectTargetContext)?.selectForDrag;
  const select = useMemoizedFn(() => selectForDrag?.(ownerId, key));
  useLayoutEffect(() => {
    if (enabled && reserveSelection && reserveSelection !== parentOwner)
      return reserveSelection(select);
  }, [enabled, reserveSelection, parentOwner, select]);
}

/** Only the active item/input offers its nearest enclosing frame as a parent. */
export function RteParentSelectionAnchor({
  active,
  anchorRef,
}: {
  active: boolean;
  anchorRef: React.RefObject<ViewInstance | null>;
}) {
  const parentFrame = useContext(ParentFrameContext);
  const parentSelected = useRteSelectionTarget(
    parentFrame?.selectionKey ?? '',
    false,
  );
  const register = useContext(SelectTargetContext)?.registerParent;
  useLayoutEffect(() => {
    if (active && parentFrame && !parentSelected) {
      return register?.({ anchorRef, select: parentFrame.select });
    }
  }, [active, anchorRef, parentFrame, parentSelected, register]);
  return null;
}

export function useRteParentSelection() {
  return useContext(SelectionContext)?.parent;
}

export function RteSelectionFrame<TData>({
  children,
  selectionKey,
  ownerId,
  selected = false,
  onSelect,
  context,
  menu,
  controls = {},
  resize,
  style,
}: React.PropsWithChildren<{
  selectionKey: string;
  ownerId: string;
  selected?: boolean;
  onSelect?: (explicit?: boolean) => boolean | void;
  context: WidgetMenuContext<TData>;
  menu(context: WidgetMenuContext<TData>): readonly WidgetMenuItem[];
  controls?: WidgetSelectionControls;
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
  resize?: Omit<RteResizeHandlesProps, 'layout'> & {
    layout: WidgetResizeFrameLayout;
  };
}>) {
  const selection = useContext(SelectTargetContext);
  const target = useBlockRenderValue(
    useContext(SelectionKeyContext),
    selectionKey,
  );
  const widget = useOptionalRteWidget();
  const drag = useSortableDrag();
  const enclosingFrame = useContext(ParentFrameContext);
  const presentDrawer = useRtePresentDrawer();
  const { t } = useTranslation();
  const showError = useRteError();
  const ref = useRef<ViewInstance>(null);
  const frameRef = useRef<ViewInstance>(null);
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const resizeHeight = resize?.layout.height ?? measuredHeight;
  const press = useRef({ x: 0, y: 0 });
  const [anchor, setAnchor] = useState<{
    rect: MenuAnchorRect;
    view: ViewInstance;
  } | null>(null);
  const closeMenu = useCallback(() => setAnchor(null), []);
  const active = selection ? target?.active === true : selected;
  const menuTarget = selection ? target?.menuTarget === true : active;
  const select = useMemoizedFn((explicit = false) => {
    if (onSelect) {
      if (onSelect(explicit) === false) return;
    } else {
      widget?.edit?.requestSelect?.();
    }
    selection?.select(ownerId, selectionKey);
  });
  const selectExplicitly = useMemoizedFn(() => select(true));
  useRteDragSelection(ownerId, selectionKey);
  const dragSelectionOwner = drag?.reserveSelection;
  const parentFrame = useMemo(
    () => ({ selectionKey, select: selectExplicitly, dragSelectionOwner }),
    [selectExplicitly, selectionKey, dragSelectionOwner],
  );
  if (anchor && !selection && !active) setAnchor(null);
  const buildsMenu = active || menuTarget || anchor !== null;
  const items = useMemo(() => {
    if (!buildsMenu) return [];
    return menu({
      ...context,
      closeMenu,
      presentDrawer,
      measureBlockHeight: onMeasured =>
        frameRef.current?.measureInWindow((_x, _y, _width, height) =>
          onMeasured(height),
        ),
    });
  }, [buildsMenu, closeMenu, context, menu, presentDrawer]);
  const openMenu = useMemoizedFn(() => {
    selection?.onBlurInput?.();
    const view = ref.current ?? frameRef.current;
    view?.measureInWindow((x, y, width, height) =>
      setAnchor({ rect: { x, y, width, height }, view }),
    );
  });
  const registerMenu = selection?.registerMenu;
  const hasMenu = items.length > 0;
  const remove = useMemoizedFn(() => context.remove());
  useLayoutEffect(() => {
    if (menuTarget)
      return registerMenu?.(selectionKey, hasMenu ? openMenu : undefined, {
        canRemove: context.canRemove,
        remove,
      });
  }, [
    menuTarget,
    hasMenu,
    registerMenu,
    selectionKey,
    openMenu,
    context.canRemove,
    remove,
  ]);
  const renderControl = (
    corner: 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight',
  ) => {
    const control = controls[corner];
    const isMenuControl = control === WIDGET_CONTROL.MENU;
    if (
      !control ||
      control === WIDGET_CONTROL.DRAG ||
      (isMenuControl && !items.length)
    )
      return null;
    const resolvedControl: WidgetCornerControl = isMenuControl
      ? {
          icon: EditIcon,
          label: t('event:EditBlock'),
          // The frame can refocus its input when this same touch ends.
          // Run the shared menu action after the frame handles that touch.
          onPress: () => requestAnimationFrame(openMenu),
        }
      : control;
    const Icon = resolvedControl.icon;
    return (
      <AppPressable
        key={corner}
        ref={isMenuControl ? ref : undefined}
        accessibilityRole="button"
        accessibilityLabel={resolvedControl.label}
        accessibilityState={{
          disabled: resolvedControl.disabled,
          selected: resolvedControl.checked,
        }}
        disabled={resolvedControl.disabled}
        pressedOpacity={1}
        style={[
          styles.control,
          {
            topLeft: styles.topLeft,
            topRight: styles.topRight,
            bottomLeft: styles.bottomLeft,
            bottomRight: styles.bottomRight,
          }[corner],
        ]}
        onPress={resolvedControl.onPress}
      >
        <Icon
          width={20}
          height={20}
          color={
            resolvedControl.destructive ? colors.red[600] : colors.shades[900]
          }
        />
      </AppPressable>
    );
  };
  return (
    <View
      ref={frameRef}
      collapsable={false}
      onLayout={
        resize && resize.layout.height === undefined
          ? event => setMeasuredHeight(event.nativeEvent.layout.height)
          : undefined
      }
      style={[
        styles.frame,
        style,
        resize && {
          width: resize.layout.width,
          height: resize.layout.height,
          alignSelf: resize.layout.alignSelf,
        },
        // At 100% width the resize hit targets extend over the side cursor zones.
        resize && active && styles.activeResizeFrame,
      ]}
      onTouchStartCapture={event => {
        press.current = {
          x: event.nativeEvent.pageX,
          y: event.nativeEvent.pageY,
        };
      }}
      onTouchEndCapture={event => {
        const withinTapSlop =
          Math.abs(event.nativeEvent.pageX - press.current.x) <= 8 &&
          Math.abs(event.nativeEvent.pageY - press.current.y) <= 8;
        if (withinTapSlop) select();
      }}
    >
      <ParentFrameContext.Provider value={parentFrame}>
        {children}
      </ParentFrameContext.Provider>
      <RteParentSelectionAnchor active={active} anchorRef={frameRef} />
      {active ? (
        <>
          {resize ? (
            resizeHeight > 0 && (
              <RteResizeHandles
                {...resize}
                layout={{ ...resize.layout, height: resizeHeight }}
              />
            )
          ) : (
            <View
              pointerEvents="none"
              testID="rte-selection-border"
              style={styles.border}
            />
          )}
          {drag &&
          (!enclosingFrame ||
            dragSelectionOwner !== enclosingFrame.dragSelectionOwner) &&
          controls.topLeft === WIDGET_CONTROL.DRAG
            ? drag.wrapHandle(
                <View
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={t('event:DragBlock')}
                  accessibilityState={{ disabled: drag.disabled }}
                  style={[styles.control, styles.topLeft]}
                >
                  <DragIcon width={16} height={16} color={colors.shades[900]} />
                </View>,
              )
            : null}
          {renderControl('topLeft')}
          {renderControl('topRight')}
          {renderControl('bottomLeft')}
          {renderControl('bottomRight')}
        </>
      ) : null}
      {anchor ? (
        <SelectionMenuOverlay
          selectionKey={selectionKey}
          anchor={anchor.rect}
          blockRef={anchor.view}
          items={items}
          scrollRef={selection?.scrollRef}
          scrollOffsetRef={selection?.scrollOffsetRef}
          onClosed={closeMenu}
          onActionError={() =>
            showError({
              title: t('error:OperationFailed', {
                defaultValue: 'Operation failed',
              }),
            })
          }
        />
      ) : null}
    </View>
  );
}

/** Only an open menu watches other targets. Releasing keyboard focus keeps it open. */
function SelectionMenuOverlay({
  selectionKey,
  ...props
}: React.ComponentProps<typeof WidgetContextMenuOverlay> & {
  selectionKey: string;
}) {
  const activeKey = useContext(MenuKeyContext);
  const movedToOtherTarget = activeKey !== null && activeKey !== selectionKey;
  useLayoutEffect(() => {
    if (movedToOtherTarget) props.onClosed();
  }, [movedToOtherTarget, props.onClosed]);
  return movedToOtherTarget || !props.items.length ? null : (
    <WidgetContextMenuOverlay {...props} />
  );
}

const styles = StyleSheet.create({
  frame: { position: 'relative' },
  activeResizeFrame: { zIndex: 1 },
  border: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    ...EDITOR_BLOCK_SELECTION_BORDER,
  },
  control: {
    position: 'absolute',
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white.a100,
    zIndex: 1,
  },
  topLeft: { top: BORDER_WIDTH, left: BORDER_WIDTH },
  topRight: { top: BORDER_WIDTH, right: BORDER_WIDTH },
  bottomLeft: { bottom: BORDER_WIDTH, left: BORDER_WIDTH },
  bottomRight: { bottom: BORDER_WIDTH, right: BORDER_WIDTH },
});
