/**
 * RichTextEditor — 富文本编辑器主组件。
 * 支持 edit（默认）和 wysiwyg 两种呈现模式。
 * 入口文件，只为下层提供上下文，工具和高级抽象相关的概念
 *
 * ## 文件组织
 * - hooks/useEditorBlockMovement.ts：统一块移动、选区保留与视口滚动。
 * - core/EditorBlockRow.tsx：根块视图与原生文本输入默认值。
 */
/* eslint-disable max-lines */
import { useBoolean, useMemoizedFn } from 'ahooks';
import { isEqual } from 'es-toolkit';
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  type GestureResponderEvent,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
  type ViewInstance,
} from 'react-native';

import { AppPressable } from "../../atoms/ui/AppPressable";
import type { TextFormatCommands } from "./core/text/textControls";
import { type EditorTextFormatState } from "./core/text/inlineTextInputTypes";
import {
  type TypingColorOverrideEntry,
  resolveEffectiveTypingColor,
} from "./core/text/typingColorOverride";
import { sizes } from "../../../themes/appTheme";

import { RtePortal } from './RtePortal';
import { BlockDragPreviewHost } from './core/BlockDragPreviewHost';
import {
  EditorBlockPresentationProvider,
  EditorDocumentBlockList,
  RootEditorBlockRow,
} from './core/EditorBlockRow';
import {
  EditorDocument,
  type EditorDocumentChange,
} from './core/EditorDocument';
import { RichTextContainer } from './core/RichTextContainer';
import {
  didAdjacentLayoutChange,
  swapAdjacentEditorPlacements,
  useAdjacentEditorBlockStyles,
} from './core/adjacentBlockLayout';
import {
  BlockTransferContext,
  ROOT_BLOCK_LIST,
  useBlockTransfer,
} from './core/blockTransfer';
import {
  EditorBlockRegistryProvider,
  useBlockRegistry,
  useFocusedRegionData,
} from './core/context/EditorBlockRegistryContext';
import { EditorBlockStyleActionsProvider } from './core/context/EditorBlockStyleActionsContext';
import type { EditorBlockStyleActions } from './core/context/EditorBlockStyleActionsContext';
import { EditorCommandsProvider } from './core/context/EditorCommandsContext';
import { useRteDefinitions } from './core/context/RteDefinitionsContext';
import { type InsertBlockType, useRteEditorUi } from './core/context/RteEditorUiContext';
import { useOptionalRteHost } from './core/context/RteHostContext';
import { RteFontScope } from './core/fonts/RteFontScope';
import type { FontRuntime } from './core/fonts/fontRuntime';
import type {
  InlineNodeAdapter,
  VariableDefinitions,
} from './core/registry/types';
import type { BlockInstance } from './core/runtime/BlockInstance';
import { WidgetRuntimeContextImpl } from './core/runtime/WidgetRuntimeContext';
import type { ContentInsertionTarget } from './core/runtime/controllers';
import { RteSelectionProvider } from './core/selection-menu/RteSelectionFrame';
import { RteSelectionSurface } from './core/selection-menu/RteSelectionSurface';
import type {
  FlowSlot,
  SortableDropPlacement,
} from './core/sortableBlockTypes';
import { DEFAULT_EDITOR_TEXT_STYLE } from './edit/constants';
import type {
  EditorBlock,
  EditorBlockLayout,
  EditorTextAlign,
  EditorTextBlock,
  EditorTextLinkDraft,
  EditorTextSelectionRange,
  EditorTextStyle,
} from './edit/types';
import {
  applyStyleToTextRuns,
  computeBlockInsertion,
  createTextBlock,
  getLinkRangeAtSelection,
  getTextStyleAtSelection,
  getToolbarInlineColorAtSelection,
  getToolbarTextStyleAtSelection,
  removeLinkFromTextRuns,
} from './edit/utils';
import { getNearestTextBlockIdInGap } from './edit/utils/block-hit-testing';
import { useEditorBlockMovement } from './hooks/useEditorBlockMovement';
import {
  type HistoryCoalesce,
  createEditorHistory,
} from './hooks/useEditorHistory';
import { useEditorPaste } from './hooks/useEditorPaste';
import { useEditorRecentColors } from './hooks/useEditorRecentColors';
import { useEditorTextSelection } from './hooks/useEditorTextSelection';
import { type ScrollablePopoverRef } from './hooks/useScrollPopoverIntoView';
import { createEditorBlocksFromBodyJson } from './serialization/deserialization';
import { buildBodyJsonFromEditorBlocks } from './serialization/serialize';
import type { RichTextNode } from './types';
import { isDefaultTextColor } from './utils/colors';
import { resolveRichTextViewRegistry } from './view/createRichTextViewRegistry';

export interface RichTextEditorProps {
  /** Native link activation delegates opaque node metadata to its caller. */
  onLinkPress?: (payload: import('./types').RichTextLinkPayload) => void;
  disableLinkNavigation?: boolean;
  /** Presentation defaults only; never written into content/history. */
  defaultTextStyle?: import('react-native').TextStyle;
  /** Width measured by the screen shell before deferred mount. */
  initialContentWidth?: number;
  /** Canvas color for detached editor surfaces; never persisted. */
  defaultBackgroundColor?: string;
  defaultFontFamily?: string;
  onDefaultFontFamilyChange?: (family: string) => void;
  fontRuntime?: FontRuntime;
  initialBodyJson?: string | null;
  initialPlainText?: string | null;
  /** Observe document changes without serializing bodyJson. */
  onDocumentChange?: (change: EditorDocumentChange) => void;
  onChangeBodyJson?: (bodyJson: string) => void;
  /**
   * 空内容时是否自动聚焦第一行（弹出键盘）。
   * 默认 true：无内容时 autoFocus 让用户立刻可以打字。
   * Screen 层有 pendingDraft（Restore 抽屉等待用户决策）时传 false，
   * 避免抽屉遮罩与 auto-focus 键盘同帧冲突。
   */
  autoFocusEmpty?: boolean;
  /** Business-provided variable definitions used when serializing email HTML. */
  variableDefinitions?: VariableDefinitions;
  inlineNodeAdapters?: InlineNodeAdapter[];
  /** Central block deletion policy for business-specific protected blocks. */
  isBlockDeletable?: (block: EditorBlock<unknown>) => boolean;
  /**
   * 外层 ScrollView 的 ref，用于选中媒体块后把 popover 菜单滚入可见区域。
   * 由 Screen 层透传，仅 wysiwyg 变体生效。
   */
  popoverScrollRef?: React.RefObject<ScrollablePopoverRef | null>;
  /**
   * 外层 ScrollView 的当前 offset ref，配合 popoverScrollRef 使用。
   * Screen 层 onScroll 中维护。
   */
  popoverScrollOffsetRef?: React.RefObject<number>;
  ref?: React.Ref<RichTextEditorHandle>;
}

/**
 * RichTextEditor 暴露的 ref handle。
 *
 * `prepareSave` 等待每个 widget 实例的异步保存准备，
 * 读取处理完成后的最新文档并返回 bodyJson；任一准备失败则 reject。
 *
 * `undo` / `redo` / `canUndo` / `canRedo` / `subscribeHistory` 暴露 history 栈：
 * 调用方（通常是 RichTextEditorScreen）在 headerRight 上放 undo/redo 按钮,
 * 通过 subscribeHistory 订阅可执行态变化来切换 disabled。
 */
export interface RichTextEditorHandle {
  scrollToAnchor: (id: string) => Promise<boolean>;
  /** Presentation-only default; controlled props require onDefaultFontFamilyChange. */
  setDefaultFontFamily: (family: string) => boolean;
  prepareSave: () => Promise<string>;
  /** Latest edited body if it has not reached onChangeBodyJson yet. */
  getPendingBodyJson: () => string | undefined;
  /**
   * 将当前编辑器中的完整文档序列化为邮件 HTML fragment。
   * 保存场景应先调用 prepareSave，再调用 toHtml，以确保图片已经替换为远程 URL。
   */
  toHtml: () => string;
  /**
   * 撤销最后一次 commit（连续文字输入会按 500ms 窗口合并为一个条目）。
   * 返回 undo 是否真正发生了回滚（无历史时返回 false）。
   */
  undo: () => boolean;
  /** 重做。返回是否真正发生了前进（无 future 时返回 false）。 */
  redo: () => boolean;
  /** 历史栈是否可 undo（past 非空）。 */
  canUndo: () => boolean;
  /** 历史栈是否可 redo（future 非空）。 */
  canRedo: () => boolean;
  /**
   * 订阅 history 栈变化（undo/redo/commit/reset 后触发）。
   * 返回取消订阅函数。Screen 层 headerRight 的 disable 态依赖此通知。
   */
  subscribeHistory: (listener: () => void) => () => void;
  /**
   * 是否有任意抽屉（Format / Color / Link）当前处于打开状态。
   *
   * Screen 层用于 "导航返回拦截"：当 header back / 手势返回触发时若抽屉还在开,
   * 应先关闭抽屉再让屏 pop —— 否则 Format 抽屉通过 RtePortal 挂在编辑器 host 上,
   * 屏在做 exit transition 的 300ms 里抽屉 React subtree 仍渲染,
   * 用户视觉上会有 "抽屉延迟收回" 的拖尾感。
   */
  isAnyDrawerOpen: () => boolean;
  /**
   * 关闭所有抽屉（Format / Color / Link）。同步 setState（React 18 batch），
   * 与 navigation.dispatch(action) 在同一 microtask 内可共同 batch。
   * 注意：closeDrawers 不 blur 当前 active block native input —— 关抽屉
   * 场景下 keyboard 通常应保留（如选另一种格式时还要继续打字）。
   */
  closeDrawers: () => void;
  /**
   * 强制解除当前编辑态:同步 blur active block 的 native input + 收键盘 +
   * 清掉 focusedId。
   *
   * 用途:Screen 在弹覆盖式 ConfirmDrawer(如「未保存离开」)前调用,让
   * editor 彻底退出编辑态、键盘收起,确认抽屉不被键盘遮挡。
   *
   * 选择主动调用而非依赖 AppDrawer 的 dismissKeyboardOnOpen(=Keyboard.dismiss):
   * iOS 上原生 UITextView 经 bridge 桥接,RN 的 Keyboard.dismiss 对其可靠度不稳定,
   * 而 native input 自己的 .blur() 是同步、确定性的。
   */
  blurActiveBlock: () => void;
  /**
   * 用一份 bodyJson 替换编辑器全部内容（用于草稿恢复等程序性场景）。
   *
   * 行为契约：
   *   - 反序列化 bodyJson → blocks,复用 `applyHistoryRollback` 把
   *     RState + native textStorage 同步刷成新内容
   *   - **不入 undo 栈**:草稿恢复属于程序性动作,不应让用户 undo 退回恢复前
   *     的服务端值(那样会有「我点 Restore 然后 undo,内容又变回去了」的混淆)
   *   - 标记 hasChanges=true(因为内容确实与服务端值不一致了,Save 应该可点)
   *   - 调用方负责确认替换意图(通常弹 AlertDialog 二次确认)
   *
   * 返回是否成功。bodyJson 解析失败(空 / 格式错)时返回 false,不做任何变更。
   */
  restoreFromBodyJson: (bodyJson: string) => boolean;
}

const DEFAULT_BLOCK_DELETABLE = () => true;

type AnyEditorBlock = EditorBlock<unknown>;

function isTextBlock(
  block: AnyEditorBlock | null | undefined,
): block is EditorTextBlock {
  return block?.widgetKey === 'text';
}

const ROOT_TRANSFER_LIST = { id: ROOT_BLOCK_LIST };

function EditorDocumentObserver({
  document,
  onChange,
}: {
  document: EditorDocument;
  onChange: (change: EditorDocumentChange) => void;
}) {
  const revision = useSyncExternalStore(
    document.subscribe,
    document.getRevision,
  );
  useEffect(
    () => onChange(document.getChange()),
    [document, onChange, revision],
  );
  return null;
}

function RichTextEditorInner({
  initialBodyJson,
  initialPlainText,
  autoFocusEmpty = true,
  onDocumentChange,
  popoverScrollRef,
  popoverScrollOffsetRef,
  onChangeBodyJson,
  variableDefinitions,
  isBlockDeletable = DEFAULT_BLOCK_DELETABLE,
  ref,
}: RichTextEditorProps) {
  const fontHost = useOptionalRteHost()!;
  const defaultTextStyle = useOptionalRteHost()?.defaultTextStyle;
  const blockRegistry = useBlockRegistry();
  const widgetRegistry = blockRegistry.widgetRegistry;
  const menuHostAliveRef = useRef(true);
  useEffect(() => {
    menuHostAliveRef.current = true;
    return () => {
      menuHostAliveRef.current = false;
    };
  }, []);
  const [initialEditorState] = useState<{
    autoFocusedTextBlockId: string | null;
    blocks: AnyEditorBlock[];
  }>(() => {
    const nextBlocks = createEditorBlocksFromBodyJson(
      initialBodyJson,
      initialPlainText,
      widgetRegistry,
    );
    const firstBlock = nextBlocks[0];
    const autoFocusedTextBlockId =
      autoFocusEmpty &&
      nextBlocks.length === 1 &&
      isTextBlock(firstBlock) &&
      firstBlock.data.text.trim().length === 0
        ? firstBlock.id
        : null;

    return {
      autoFocusedTextBlockId,
      blocks: nextBlocks,
    };
  });

  const getRegistry = useMemoizedFn(() => widgetRegistry);
  const [document] = useState(
    () => new EditorDocument(initialEditorState.blocks, getRegistry),
  );
  useLayoutEffect(document.attach, [document]);
  const blocks = useSyncExternalStore(
    document.subscribeLayout,
    document.getLayoutBlocks,
  );
  const blockInstances = document.getOrder();
  const contentWidth = fontHost.contentWidth;
  const adjacentStyles = useAdjacentEditorBlockStyles(
    blocks,
    widgetRegistry,
    contentWidth,
  );

  const gapFocusBlockIdRef = useRef<string | null>(null);
  const pendingTextFocusBlockIdRef = useRef<string | null>(null);
  // ---------------------------------------------------------------------------
  // History 栈：所有走 `updateBlocks` 的 mutation 都会通过 `commit` 落入 undo/redo。
  // 文字输入走 `coalesce: 'text'`，500ms 窗口合并；
  // 结构性变更（heading/list/color/link/insert/...）默认 `'none'` 立即入栈。
  // 保存准备结果不走用户编辑历史，由 widget save scope 通过通用更新入口回写。
  // ---------------------------------------------------------------------------
  const blocksRef = document;
  const transferDraft = useRef<AnyEditorBlock[] | null>(null);
  const [history] = useState(createEditorHistory);
  const commitHistory = history.commit;
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    initialEditorState.autoFocusedTextBlockId,
  );
  /** 统一的 setFocusedBlockId：同时更新 selectedBlockId + blockRegistry.focusedId。 */
  const { setFocusedId } = blockRegistry;
  const setFocusedBlockId = useCallback(
    (id: string | null) => {
      pendingTextFocusBlockIdRef.current = id;
      setSelectedBlockId(id);
      setFocusedId(id);
    },
    [setFocusedId],
  );

  // wysiwyg 空内容自动 focus：selectedBlockId 由 useState 初始化为
  // autoFocusedTextBlockId，但 blockRegistry.focusedId 初始为 null，
  // 需要在 mount 时同步，否则 isEditingText 永远为 false，键盘不会弹出。
  useEffect(() => {
    if (initialEditorState.autoFocusedTextBlockId) {
      setFocusedBlockId(initialEditorState.autoFocusedTextBlockId);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [linkDrawerVisible, { set: setLinkDrawerVisible }] = useBoolean(false);
  const [colorDrawerVisible, { set: setColorDrawerVisible }] =
    useBoolean(false);
  const [typographyDrawerVisible, { set: setTypographyDrawerVisible }] =
    useBoolean(false);
  const [blockInsertDrawerVisible, { set: setBlockInsertDrawerVisible }] =
    useBoolean(false);
  const [colorDraft, setColorDraft] = useState('');
  const [colorExistingAtOpen, setColorExistingAtOpen] = useState<string | null>(
    null,
  );
  /**
   * 折叠 caret 临时 typing 色镜像（仅用于 toolbar 颜色按钮视觉反馈）。
   *
   * 背景：collapsed caret 调 `setTypingColor(hex)` 后，native typingAttributes
   * 写好新色但 React state 没感知。toolbar 的下划线色从 `toolbarInlineStyle`
   * 在 collapsed 时读 `block.style.color`（baseline）—— 不含 typing 色。于是用户
   * save 完下划线不会立即变，要打一个字符（run 写进 React state）才变。这里维持
   * 一个 override，在 collapsed 提交色时立即 set 上，让 toolbar 视觉同步。
   *
   * **生命周期 / 清除时机**（这些时机代表 typing color 失效，必须重置）：
   *   - selectedTextBlock 变化（切到别的块）
   *   - selectedTextSelection 变化（caret 移到不同位 → typingAttributes 由 native
   *     `manageTypingAttributesWithOnlySelection` 重算到 caret 前字符色，override 失效）
   *   - block.text 变化（用户输入，typed 字符已写入 run，override 自然失效）
   *
   * **实现**:override 不依赖 effect 重置(React Compiler 禁止 effect 里 setState)。
   * 改成 derived state：state 同时存绑定上下文 (blockId/start/end/textLength)，
   * 在 inline 计算时比对当前 selectedTextBlock/selectedTextSelection，任何一项
   * 不匹配就视为 override 已失效，直接返回 null。setTypingColorOverride 在生命周期
   * 触发点（handleSubmitColor / handleRemoveColor）单独更新 state。
   */
  const { recentColors, pushRecentColor } = useEditorRecentColors();
  const [typingColorOverrideEntry, setTypingColorOverrideEntry] =
    useState<TypingColorOverrideEntry | null>(null);
  const [linkDraft, setLinkDraft] = useState<EditorTextLinkDraft>({
    text: '',
    url: '',
  });
  // 标识打开 link drawer 时是「编辑已有链接」还是「新建链接」。
  // 决定 EditorLinkDrawer 的 Remove Link 是否显示。
  const [linkDrawerIsEditing, { set: setLinkDrawerIsEditing }] =
    useBoolean(false);
  // Geometry is read by hit-testing and moves. The side cursors size in native layout.
  const blockLayouts = useRef<Record<string, EditorBlockLayout>>({});
  // RN 0.87：`View` 是组件函数类型、不再携带 measureInWindow；block 节点的 ref
  // 实参类型是 HostInstance（= 根导出的 ViewInstance），故 map 值类型用 ViewInstance。
  const blockViewRefs = useRef(new Map<string, ViewInstance>());
  const blockListViewRef = useRef<ViewInstance | null>(null);
  const hasChangesRef = useRef(false);
  const setHasChangesTrue = useCallback(() => {
    hasChangesRef.current = true;
  }, []);

  // ---- Non-text block cursor state ----
  // 当非文本块获得「光标焦点」时，记录其 blockId。
  // null = 无光标聚焦。
  const [focusedNonTextBlockId, setFocusedNonTextBlockId] = useState<
    string | null
  >(null);
  // 光标位于块的哪一侧：'right' = 块右侧（用户从块右边进入），
  // 'left' = 块左侧（用户从块左边进入）。null = 无光标（键盘关闭时）。
  const [focusedNonTextSide, setFocusedNonTextSide] = useState<
    'left' | 'right' | null
  >('right');
  // 共享 hidden TextInput —— 捕获键盘事件（Backspace），同时持有
  // first responder 保持键盘打开。
  // RN 0.87：ref 类型换用生成版 TextInputInstance（携带 focus/blur 等命令方法）。
  const hiddenTextInputRef = useRef<TextInputInstance>(null);
  const isDraggingRef = useRef(false);
  const focusHiddenInput = useCallback(() => {
    if (!isDraggingRef.current) hiddenTextInputRef.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (focusedNonTextBlockId && blockRegistry.focusedId === null)
      focusHiddenInput();
  }, [focusedNonTextBlockId, blockRegistry.focusedId, focusHiddenInput]);
  // Selection captured when opening a drawer (color / typography / link). The
  // user's selection often collapses while the drawer is open (keyboard
  // dismiss, focus changes), so we apply changes against the captured range
  // instead of the live selection.
  const drawerSelectionRef = useRef<EditorTextSelectionRange | null>(null);
  // 记录 Color 抽屉的触发入口：
  // - 'toolbar'：走 selection-aware（collapsed → setTypingColor 软状态；range → 区间 runs）
  // - 'format' ：走整段涂色（不看光标/选区，整个块 block.style + runs 统一改色）
  // 两个入口共用同一个 Color 抽屉 UI，但 submit/remove 时按 source 分流。
  const colorDrawerSourceRef = useRef<'toolbar' | 'format'>('toolbar');
  // Link edits in WYSIWYG mode should keep the enriched input mounted so we can
  // apply `setLink/removeLink` directly instead of rebuilding HTML externally.
  // 任何抽屉（Link / Typography / Color ...）打开期间需要抑制 native input 的
  // onBlur 引发的「退出编辑」状态变更。每个抽屉在打开前置 true，关闭/提交时重置 false。
  const keepEditingTextOnDrawerBlurRef = useRef(false);
  /**
   * 任一文本格式抽屉（排版 / 颜色 / 链接）是否打开。供关闭逻辑与对外 API 复用，
   * 避免在三处调用点重复 `typographyDrawerVisible || colorDrawerVisible || linkDrawerVisible`。
   */
  const anyDrawerOpen = useMemoizedFn(
    () => typographyDrawerVisible || colorDrawerVisible || linkDrawerVisible,
  );
  /**
   * 统一关闭三个文本格式抽屉，并重置关联 guard（drawerSelectionRef /
   * keepEditingTextOnDrawerBlurRef），与 focusTextBlock / handleSelectBlock 内的
   * 关抽屉分支保持同口径。仅在确有抽屉打开时才执行重置，避免无谓的 ref 改写。
   */
  const closeAllDrawers = useMemoizedFn(() => {
    if (!anyDrawerOpen()) return;
    keepEditingTextOnDrawerBlurRef.current = false;
    drawerSelectionRef.current = null;
    setTypographyDrawerVisible(false);
    setColorDrawerVisible(false);
    setLinkDrawerVisible(false);
  });
  // Keep the insertion location and focus owner through the drawer transition.
  const blockInsertionRef = useRef<{
    target: ContentInsertionTarget | null;
    cursorBlockId: string | null;
    cursorSide: 'left' | 'right' | null;
  } | null>(null);
  /**
   * 折叠态 setTypingColor 后需要在 instance.focus() 完成后重新 apply 的颜色。
   *
   * 背景：color 抽屉 submit/remove 时，先 `setTypingColor(hex)` 写入 native
   * typingAttributes，然后 `requestSelectedTextFocus` 触发
   * `instance.focus()` → native `manageTypingAttributesWithOnlySelection`
   * 从 caret 前字符重算 typingAttributes，**覆盖**刚设的值。
   * - 空行：无字符 → 回退到段落 baseline（黑色），设的红色消失。
   * - 非空行 remove color：key 被清空 → iOS 从 textStorage 前一字符继承
   *     NSForegroundColorAttributeName（旧色），baseline 没生效。
   *
   * 修复：把要 apply 的颜色存入此 ref，在 BlockRenderer focus effect
   * 的 rAF 里 `instance.focus()` 之后再调一次 `setTypingColor`，确保最终
   * typingAttributes 是我们想要的值。
   */
  const postFocusTypingColorRef = useRef<string | undefined>(undefined);
  // heading 切换 transaction prev override:
  // 用户点击「Body → Title」chip 时,触发链 split 成两步:
  // 1) applyBlockHeadingState(h1)  ← skipHistory 中间态写入
  // 2) applyBlockHeading(h1)        ← 正式 commit,prev 取自 blocksRef.current
  //
  // 但 (2) 跑时 blocksRef 已被 (1) 写成 heading 中间态 → 入栈 prev 是中间态,
  // 用户 undo 一次只能回到中间态（仍是 heading）,永远回不到「普通段落」起点。
  //
  // 此 ref 在 applyBlockHeadingState 入口捕获「操作开始前的 blocks」,
  // applyBlockHeading commit 时若 ref 非空,用它作为入栈 prev 而非 blocksRef。
  // 详细见 updateBlocks 的 `historyPrevOverride` option。
  const [enrichedStyleStates] = useState<Record<string, EditorTextFormatState>>(
    {},
  );

  const reportedBlocksRef = useRef(initialEditorState.blocks);
  const encodedBodyRef = useRef<{
    blocks: AnyEditorBlock[];
    registry: typeof widgetRegistry;
    bodyJson: string;
  } | null>(null);
  const readBodyJson = useMemoizedFn(() => {
    const current = blocksRef.current;
    const cached = encodedBodyRef.current;
    if (cached?.blocks === current && cached.registry === widgetRegistry)
      return cached.bodyJson;
    const bodyJson = buildBodyJsonFromEditorBlocks(current, widgetRegistry);
    encodedBodyRef.current = {
      blocks: current,
      registry: widgetRegistry,
      bodyJson,
    };
    return bodyJson;
  });
  const getPendingBodyJson = useMemoizedFn(() =>
    hasChangesRef.current && blocksRef.current !== reportedBlocksRef.current
      ? readBodyJson()
      : undefined,
  );
  const publishDocumentChange = useMemoizedFn(
    (change: EditorDocumentChange) => {
      if (!hasChangesRef.current) return;
      onDocumentChange?.(change);
      if (onChangeBodyJson) {
        const bodyJson = readBodyJson();
        reportedBlocksRef.current = blocksRef.current;
        onChangeBodyJson(bodyJson);
      }
    },
  );

  // ---------------------------------------------------------------------------
  // 保存前等待实例树的异步准备，再从最新模型编码文档。
  // ---------------------------------------------------------------------------
  const saveRuntime = useMemo(
    () => new WidgetRuntimeContextImpl('editor', 'root'),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Replacing definitions ends the previous save lifecycle.
    [widgetRegistry],
  );
  useEffect(() => () => saveRuntime.dispose(), [saveRuntime]);
  const preparingSave = useRef<Promise<string> | null>(null);
  const prepareSave = useMemoizedFn((): Promise<string> => {
    if (preparingSave.current) return preparingSave.current;
    const activeRegion = blockRegistry.focusedId
      ? blockRegistry.getRegion(blockRegistry.focusedId)
      : undefined;
    const pending = Promise.resolve(activeRegion?.ref?.current?.flushEdits?.())
      .then(() => saveRuntime.prepareSave())
      .then(() => {
        if (saveRuntime.isDisposed)
          throw new Error('Editor was closed before save completed.');
        return readBodyJson();
      })
      .finally(() => {
        preparingSave.current = null;
      });
    preparingSave.current = pending;
    return pending;
  });

  // useImperativeHandle 在文件下方（与 undo/redo handlers 一起）合并所有字段。

  const selectedBlock = selectedBlockId
    ? (document.getBlock(selectedBlockId) ?? null)
    : null;
  const selectedTextBlock = isTextBlock(selectedBlock) ? selectedBlock : null;
  /**
   * 「正在编辑的 text block」blockId（registry.focusedId 即权威 source）。
   * TextWidget 在 onFocus 时调 setFocusedId，
   * 抽屉 blur 链路不再清空它（guard：keepEditingTextOnDrawerBlurRef）。
   */
  const activeEditingBlockId = blockRegistry.focusedId;

  /**
   * 通过 registry 获取当前聚焦块的 native input ref。
   * 替代原来的 activeEnrichedInputRef——后者是并行的快捷通道，
   * 现统一走 block registry 获取。
   */
  const getActiveInput = useCallback(() => {
    if (!activeEditingBlockId) return null;
    return blockRegistry.getRegion(activeEditingBlockId)?.ref?.current ?? null;
  }, [activeEditingBlockId, blockRegistry]);

  const isEditingSelectedText =
    selectedTextBlock?.id != null &&
    activeEditingBlockId === selectedTextBlock.id;

  /**
   * 当前 region 由子容器拥有时，格式和焦点通过 controller 写回。
   * 覆盖受限输入与普通子文档文本，不依赖容器类型或 ID 结构。
   */
  const isEditingChildRegion = (() => {
    const focusedId = blockRegistry.focusedId;
    if (!focusedId) return false;
    const handle = blockRegistry.getRegion(focusedId);
    return Boolean(handle && !blocks.some(block => block.id === focusedId));
  })();
  const activeFocusedHandle = activeEditingBlockId
    ? blockRegistry.getRegion(activeEditingBlockId)
    : null;
  // 嵌套文本区域的临时数据已被 block registry 取代：
  // TextWidget 的 getData() 返回实时数据，drawer 通过 useFocusedRegion() 读取。
  // appliedInlineStyle 通过 handle.updateData() 更新，不会被 native round-trip 覆盖。

  /** toolbar 是否处于"可操作"状态：以 focused region 为主，保留 block 状态兜底。 */
  const isToolbarActive =
    isEditingSelectedText ||
    (activeFocusedHandle?.type === 'text' &&
      activeFocusedHandle.capabilities.formatting) ||
    isEditingChildRegion;

  // BlockRegistry：toolbar/drawer 的统一数据源。
  // TextWidget 注册 handle，pushData/pushSelection/pushEnrichedState
  // 通过 focusedId 过滤，只有当前聚焦的 input 的数据会更新这些 state。

  /**
   * toolbar 是否对"非文本块光标聚焦"状态生效。
   *
   * 当用户触发 image/video/table 等非文本块的左右光标 (handleFocusNonTextCursor)
   * 时，hidden input 持有键盘 first responder。这种状态下原 toolbar 渲染条件
   * (selectedTextBlock && isEditingSelectedText) 不满足 → toolbar 不显示 → 用户
   * 没法快速插入 block/media。这里把条件扩到"或 (focusedNonTextBlockId != null)"，
   * 保持 toolbar 完整渲染（与 Apple Notes 一致：不删按钮），用 formattingDisabled
   * 把 BIUS/Align/Link/Color/Format 等"当前块不支持的操作"全部 dim 即可。
   * Insert block / Insert media 仍可点。
   */
  const isToolbarVisibleForNonTextCursor = focusedNonTextBlockId != null;
  const isToolbarVisibleForSelectedText = selectedTextBlock != null;

  /**
   * 所有 RState block 变更的统一入口。
   *
   * 每次调用：
   * 1. 通过 updater 算出 nextBlocks
   * 2. 把 (prevBlocks, nextBlocks) 推入 history.commit —— prev 是入栈快照,
   *    next 不入栈，由文档实例持有
   * 3. 提交新快照并通知受影响的 block / 布局订阅者
   *
   * `coalesce` 参数决定 history 入栈合并模式：
   * - `'none'`（默认）：结构性变更，立即入栈
   * - `'text'`：文字输入，500ms 窗口合并
   *
   * `skipHistory: true` 时跳过 history.commit —— 用于「同一次用户操作的
   * 多步中间态」。典型场景：`applyBlockHeading` 路径会先调
   * `applyBlockHeadingState` 写一遍 RState（RState-only, 反推 setValue 之前
   * 提前 set 防止 flicker），再调 `applyBlockHeading` 走 setValue + RState。
   * 若两次都入栈，用户 undo 一次只回到中间态（仍 heading），体验上是 bug。
   * 让中间态 `applyBlockHeadingState` 用 skipHistory，最终态 `applyBlockHeading`
   * 正常入栈 —— 一次用户操作只产生一条 history 条目，undo 直接回到操作前。
   *
   * 保存准备同样经此入口回写，显式使用 skipHistory 避免污染用户编辑历史。
   */
  const updateBlocks = useCallback(
    (
      updater: (currentBlocks: EditorBlock[]) => EditorBlock[],
      options?: {
        coalesce?: HistoryCoalesce;
        /** 跳过 history 入栈 —— 用于一次用户操作多步中间态合并。 */
        skipHistory?: boolean;
        /**
         * 覆盖 history.commit 的 prevBlocks。
         *
         * 默认 prev 取自 `blocksRef.current`(当前最新)。同一次用户操作多步
         * 中间态写过的代码(如 applyBlockHeadingState + applyBlockHeading)
         * 在最终 commit 时,blocksRef 已是中间态 —— 入栈 prev 应当是操作开始
         * 之前的状态,而不是中间态。caller 在 operation-start 时把 snapshot
         * 存下,在最终 commit 传此 override,让 undo 一次回到操作之前。
         */
        historyPrevOverride?: AnyEditorBlock[];
      },
    ) => {
      if (transferDraft.current) {
        transferDraft.current = updater(transferDraft.current);
        return;
      }
      const prevBlocks = blocksRef.current;
      const nextBlocks = updater(prevBlocks);
      document.replace(nextBlocks, options?.coalesce === 'text');
      if (!options?.skipHistory) {
        const effectivePrev = options?.historyPrevOverride ?? prevBlocks;
        commitHistory(effectivePrev, nextBlocks, {
          coalesce: options?.coalesce,
        });
      }
    },
    [commitHistory, document],
  );
  const updateBlock = useMemoizedFn(
    (
      instance: BlockInstance<EditorBlock>,
      updater: (block: EditorBlock) => EditorBlock,
      options?: Parameters<typeof updateBlocks>[1],
    ) => {
      if (!document.has(instance)) return;
      if (transferDraft.current || options?.historyPrevOverride) {
        updateBlocks(
          items =>
            items.map(block =>
              block.id === instance.id ? updater(block) : block,
            ),
          options,
        );
        return;
      }
      const previous = instance.getSnapshot();
      const next = updater(previous);
      if (next === previous) return;
      const contentOnly =
        options?.coalesce === 'text' ||
        (previous.widgetKey !== 'text' &&
          !didAdjacentLayoutChange(
            previous,
            next,
            document.current,
            widgetRegistry,
            contentWidth,
          ));
      document.updateBlock(
        instance,
        next,
        contentOnly,
        options?.coalesce === 'text',
      );
      if (!options?.skipHistory)
        history.commitBlock(previous, next, options?.coalesce);
    },
  );

  const {
    canReorderBlocks,
    canMoveBlockUp,
    canMoveBlockDown,
    moveBlock,
    moveSelectedBlock,
    prepareMove,
    isPreservingNonTextFocus,
    cancelMove,
    revealAfterKeyboard,
  } = useEditorBlockMovement({
    blocks,
    getBlocks: () => blocksRef.current,
    registry: blockRegistry,
    selectedBlockId,
    nonTextBlockId: focusedNonTextBlockId,
    updateBlocks,
    setHasChangesTrue,
    blockViewRefs,
    blockListViewRef,
    getBlockLayout: blockId => blockLayouts.current[blockId],
    nonTextInputRef: hiddenTextInputRef,
    scrollRef: popoverScrollRef,
    scrollOffsetRef: popoverScrollOffsetRef,
  });
  const handleSortableBlockDrop = useMemoizedFn(
    (blockId: string, delta: number, drop?: SortableDropPlacement) => {
      if (delta === 0) return;
      // Pointer dragging owns the viewport and restores focus only after settling.
      setHasChangesTrue();
      updateBlocks(current => {
        const from = current.findIndex(block => block.id === blockId);
        const to = from + delta;
        const next = [...current];
        if (drop?.swapPlacement && next[to]?.id === drop.id) {
          [next[from], next[to]] = swapAdjacentEditorPlacements(
            next[from],
            next[to],
            widgetRegistry,
          );
        }
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
    },
  );

  // 文本块选区 / 输入态样式 / focus 请求通道：state + selectors + helpers
  // 全部由 useEditorTextSelection 集中持有，主组件只保留跨块类型的
  // selectedBlockId / blockRegistry.focusedId 等"块选择"状态。
  const {
    focusRequestKey,

    selectedTextSelection,

    buildBlockInputTextStyle,
    // getBlockInputTextStyle, // TextWidget 自管理 textStyle
    getBlockTextSelection,
    getCurrentTextBlock,
    setBlockInputTextStyle,
    setBlockTextSelection,

    setFocusRequestKey,

    syncCollapsedTypingStyle,
  } = useEditorTextSelection({
    selectedTextBlock,
    updateBlocks,
    getBlocks: () => blocksRef.current,
    initialFocusRequestKey: initialEditorState.autoFocusedTextBlockId ? 1 : 0,
  });

  // -----------------------------------------------------------------------
  // Post-focus typing color re-apply
  // -----------------------------------------------------------------------
  // setTypingColor 在折叠态写入 native typingAttributes，但紧接着的
  // requestSelectedTextFocus → instance.focus() → manageTypingAttributesWithOnlySelection
  // 会从 caret 前字符重算 typingAttributes，覆盖刚设的值。
  //
  // 时序保证：React effect 执行顺序是 child → parent。BlockRenderer
  // (child) 的 focus effect 先执行，注册 rAF_A（instance.focus()）；
  // 本 effect（parent）后执行，注册 rAF_B（setTypingColor）。
  // 浏览器 rAF 队列按注册顺序消费，所以 rAF_A 先跑完（focus + native 重算），
  // rAF_B 再跑（重新 apply 正确的 typing color）。
  useEffect(() => {
    const pendingColor = postFocusTypingColorRef.current;
    if (pendingColor == null || focusRequestKey <= 0) {
      return;
    }
    // 立即消费 ref，防止重复 apply
    postFocusTypingColorRef.current = undefined;
    requestAnimationFrame(() => {
      getActiveInput()?.setTypingColor(pendingColor);
    });
  }, [focusRequestKey, getActiveInput]);

  // link 按钮高亮：collapsed caret 在 link 字内（含 link 末尾，锚定前一字符）或
  // range selection 整段都在单 link run 内 → 亮。
  // 之前排除 collapsed 是为了避免「光标落在 link 后空白处仍然亮」的误判，但
  // getLinkAtSelection collapsed 分支只查前一字符，行为是正确的：caret 在 link
  // 末尾（如 `Aaaa|`）会亮（这里前一字符 'a' 是 link 一部分），跟 Apple Notes 一致。
  //
  // EditorBlockRegistry 统一：focusedData / focusedSelection 来自
  // TextWidget 注册的 handle，toolbar/drawer 无需区分 input 类型。

  // Context-based unified data：toolbar/drawer 的统一数据源。
  // TextWidget mount 时向 EditorBlockRegistry 注册 handle，
  // focus 时推送 data，toolbar 与抽屉只读取当前 region。
  const { focusedData, focusedEnrichedState, focusedSelection } =
    useFocusedRegionData();

  const activeEditorSelection = focusedSelection ?? selectedTextSelection;

  const effectiveTypingColorOverride = resolveEffectiveTypingColor(
    typingColorOverrideEntry,
    focusedData && activeEditorSelection
      ? {
          blockId: activeEditingBlockId,
          start: activeEditorSelection.start,
          end: activeEditorSelection.end,
          textLength: focusedData.text.length,
        }
      : null,
  );

  const selectedEnrichedStyleState =
    focusedEnrichedState ??
    (isToolbarActive && activeEditingBlockId
      ? (enrichedStyleStates[activeEditingBlockId] ?? null)
      : null);

  // 段落级 BIUS 的统一口径（与 Format 抽屉 `uniformBlockStyle` 完全同源）：
  // `getToolbarTextStyleAtSelection(runs, {0, totalLen}, block.style)` 算出的
  // "整块所有 runs 都带该 style"，供段落级格式的激活和禁用判断。
  //
  // 同一份 `uniformBlockStyle` 同时供 toolbar active state (下方 toolbarActiveStyle)
  // 和 disabled state (下方 disabledInlineFormats) 使用, 保证两者口径一致。
  const uniformBlockStyle = focusedData
    ? {
        ...getToolbarTextStyleAtSelection(
          focusedData.runs,
          { end: focusedData.text.length, start: 0 },
          focusedData.style,
        ),
        // alignment 是段落级属性，存在 block.style.align 而非 runs 中，
        // 必须显式覆盖，否则 getToolbarTextStyleAtSelection 返回 run[0] 的默认 left。
        align: focusedData.style.align,
      }
    : DEFAULT_EDITOR_TEXT_STYLE;

  // Derived: 仅当 override 记录的上下文与当前选区/文本完全匹配时才使用 override 色，
  // 任一不匹配（切块 / caret 移动 / 已输入字符）即自动失效，返回 null。
  // 这避免了 effect 里 setState（React Compiler 禁用），用 derived state 取代。
  // 失效规则抽在 `core/text/typingColorOverride.ts` 里，配 test 保护（防止多轮 native/JS 来回
  // 修改时这层 invariant 被无声破坏）。

  // 颜色按钮高亮：选中范围内 runs 统一颜色且不等于默认文本色时才亮起。
  //
  // EditorBlockRegistry 统一：focusedData + focusedSelection 覆盖 TextWidget 和
  // layout column。context 为空时 fallback 到 legacy selectedTextBlock 路径
  // （含 typingColorOverride 处理 collapsed caret 色）。

  /**
   * 判断 collapsed 选区上"匹配按钮点击导致的新 typing style"是否应该回写到
   * block.style：当且仅当 selection collapsed 且 (在块首、行首、或从无 bold
   * 启用 bold) 时才同步——keep typing behavior consistent with UX expectation。
   */
  const captureInsertionTarget = ():
    | ContentInsertionTarget
    | null
    | undefined => {
    const handle = blockRegistry.focusedId
      ? blockRegistry.getRegion(blockRegistry.focusedId)
      : undefined;
    if (handle && !handle.capabilities.insertBlock) return undefined;
    return (
      handle?.commands.captureInsertionTarget?.(handle.getSelection()) ?? null
    );
  };
  const insertBlocksAtCurrentLocation = (
    nextBlocks: AnyEditorBlock[],
    options: {
      appendAfterCurrentBlock?: boolean;
      cursorFocusBlockId?: string | null;
      cursorSide?: 'left' | 'right';
      ensureTrailingTextBlock?: boolean;
      focusInsertedTextBlock?: boolean;
      focusTrailingTextBlock?: boolean;
      selectInsertedBlock?: boolean;
      revealFocusedText?: boolean;
      target?: ContentInsertionTarget | null;
    } = {},
  ) => {
    if (!nextBlocks.length) {
      return;
    }

    const target =
      options.target === undefined ? captureInsertionTarget() : options.target;
    if (target === undefined) return;
    if (target) {
      target.insertBlocks(nextBlocks, options);
      return;
    }

    const { blocks, nextSelectedId, nextEditingId, nextSelection } =
      computeBlockInsertion(
        blocksRef.current,
        activeEditingBlockId,
        selectedBlockId,
        selectedTextSelection,
        nextBlocks,
        options,
      );

    setHasChangesTrue();
    updateBlocks(() => blocks);

    if (options.selectInsertedBlock) {
      pendingTextFocusBlockIdRef.current = null;
      setFocusedNonTextBlockId(null);
      setFocusedNonTextSide(null);
      setSelectedBlockId(nextSelectedId);
      blockRegistry.setFocusedId(null);
      return;
    }

    const editingBlock = blocks.find(block => block.id === nextEditingId);
    if (isTextBlock(editingBlock) && nextSelection) {
      focusTextBlock(editingBlock, nextSelection);
      if (options.revealFocusedText)
        revealAfterKeyboard(editingBlock.id, editingBlock.id);
      return;
    }

    // A newly inserted non-text block does not automatically become selected.
    const insertedBlockType = nextBlocks.at(-1)?.widgetKey;
    pendingTextFocusBlockIdRef.current = null;
    setSelectedBlockId(insertedBlockType === 'text' ? nextSelectedId : null);
    blockRegistry.setFocusedId(null);
  };

  /**
   * 粘贴板 HTML 拦截入口 ——
   *
   * 文本插件通过 `onPasteHtml` 提供原始 HTML 和粘贴时的选区。
   *
   * - 接 parser 解析 raw HTML 成 EditorBlock[]
   * - 统一调用 `insertBlocksAtCurrentLocation` 在 selection 处一次原子插入
   *   （与 Enter split / image insert 共享 history 入栈路径）
   * - 任何解析异常都 fallback 到纯文本块（绝不阻塞 paste）
   *
   * 详见 `hooks/useEditorPaste.ts` 与 `edit/utils/html-parser/`。
   */
  const { handlePasteHtml } = useEditorPaste(
    {
      widgetRegistry,
      getActiveEditingBlockId: () => blockRegistry.focusedId,
      insertBlocks: useMemoizedFn((blocks: AnyEditorBlock[]) => {
        insertBlocksAtCurrentLocation(blocks);
      }),
    },
    DEFAULT_EDITOR_TEXT_STYLE,
  );

  const handleSelectBlock = useMemoizedFn(
    (blockId: string, focusedRegionId?: string) => {
      const block = blocksRef.current.find(item => item.id === blockId);
      if (block?.widgetKey === 'text' || focusedRegionId) {
        setFocusedNonTextBlockId(null);
        setFocusedNonTextSide(null);
      }
      const transfersInput = Boolean(
        block && block.widgetKey !== 'text' && !focusedRegionId,
      );
      if (transfersInput) {
        setFocusedNonTextBlockId(blockId);
        setFocusedNonTextSide('right');
        blockRegistry.setFocusedId(null);
        focusHiddenInput();
      }
      pendingTextFocusBlockIdRef.current = blockId;
      setSelectedBlockId(blockId);
      // 抽屉 blur 非 trigger 的 onFocus 路径：registry 应同步新 block id
      // （若已是 blockId 则 no-op，避免重复触发内部 selection push）。
      const nextFocusedId =
        focusedRegionId ?? (transfersInput ? null : blockId);
      if (blockRegistry.focusedId !== nextFocusedId) {
        blockRegistry.setFocusedId(nextFocusedId);
      }

      if (Platform.OS === 'android' && block?.widgetKey === 'text') {
        revealAfterKeyboard(blockId, blockId);
      }

      // Block 重新获得焦点（WYSIWYG 编辑态 onFocus → onSelect）时收起抽屉。
      // 覆盖「Format 抽屉打开后点击同一行 / 同一 block / 别的 block」：用户点击
      // → native input 获得 first responder → onFocus → onSelect(blockId) → 此处。
      //
      // **不再**用 keepEditingTextOnDrawerBlurRef gate 此处。抽屉 toggle 链路
      // （runEnrichedTypographyCommand / handleIndent / handleSelectAlign）在抽屉
      // 打开时**不**调 focus / setFocusRequestKey（详见各自注释），故不会触发
      // onFocus→onSelect、不会走到这里；guard 误关的风险不存在。guard 仍保留给
      // handleStopEditingText（onBlur 防卸载）。必须先 reset guard 再关, 否则
      // onClose 再 onRequestFocus 死循环。
      closeAllDrawers();
    },
  );

  const handleBlockDragEnd = useMemoizedFn((blockId: string) => {
    const block = blocksRef.current.find(item => item.id === blockId);
    if (isTextBlock(block)) {
      focusTextBlock(block);
      return;
    }
    cancelMove();
    revealAfterKeyboard(blockId);
    handleSelectBlock(blockId);
  });
  const blockTransfer = useBlockTransfer({
    getBlocks: () => blocksRef.current,
    commit: (updateChild, updateRoot) => {
      const previous = blocksRef.current;
      transferDraft.current = previous;
      try {
        updateChild();
        if (transferDraft.current === previous) return false;
        const next = updateRoot(transferDraft.current);
        transferDraft.current = null;
        setHasChangesTrue();
        updateBlocks(() => next);
        return true;
      } finally {
        transferDraft.current = null;
      }
    },
    focus: handleBlockDragEnd,
  });

  const handleBlockDragStart = useMemoizedFn(() => {
    cancelMove();
    const regionId = blockRegistry.focusedId;
    const region = regionId ? blockRegistry.getRegion(regionId) : undefined;
    const selection = region?.getSelection() ?? null;
    const nonTextId = focusedNonTextBlockId;
    const cursorSide = focusedNonTextSide;
    const selectedId = selectedBlockId;
    const blockId = focusedNonTextBlockId ?? selectedBlockId;
    isDraggingRef.current = true;
    setFocusedNonTextBlockId(null);
    setFocusedNonTextSide(null);
    blockRegistry.blurFocusedInput();
    hiddenTextInputRef.current?.blur();
    return (focusDroppedBlock?: () => void) => {
      isDraggingRef.current = false;
      if (focusDroppedBlock) {
        focusDroppedBlock();
        return;
      }
      setSelectedBlockId(selectedId);
      const input = regionId ? blockRegistry.getRegion(regionId) : undefined;
      if (input) {
        if (input.skipNextSelectionPush)
          input.skipNextSelectionPush.current = true;
        blockRegistry.setFocusedId(input.id);
        if (input.focus) input.focus();
        else input.ref?.current?.focus();
        if (selection) {
          input.setSelection(selection);
          input.getNativeInput?.()?.setSelection(selection);
        }
      } else if (nonTextId) {
        setFocusedNonTextBlockId(nonTextId);
        setFocusedNonTextSide(cursorSide);
        focusHiddenInput();
      } else if (blockId) handleSelectBlock(blockId);
    };
  });

  const blurMenuInput = useMemoizedFn(() => {
    cancelMove();
    blockRegistry.blurFocusedInput();
    hiddenTextInputRef.current?.blur();
    Keyboard.dismiss();
    setFocusedNonTextBlockId(null);
    setFocusedNonTextSide(null);
  });

  const focusTextBlock = useMemoizedFn(
    (block: EditorTextBlock, selection?: EditorTextSelectionRange | null) => {
      cancelMove();
      const nextSelection = selection ?? getBlockTextSelection(block);

      pendingTextFocusBlockIdRef.current = block.id;
      setSelectedBlockId(block.id);
      blockRegistry.setFocusedId(block.id);
      // 切到文本块时清除非文本块光标焦点（否则图片上的闪烁光标会残留）
      setFocusedNonTextBlockId(null);
      setBlockTextSelection(block.id, nextSelection);
      setBlockInputTextStyle(
        block.id,
        buildBlockInputTextStyle(block, nextSelection),
      );
      syncCollapsedTypingStyle(block.id, nextSelection);
      setFocusRequestKey(value => value + 1);
      requestAnimationFrame(() => {
        if (pendingTextFocusBlockIdRef.current !== block.id) return;
        blockRegistry.getRegion(block.id)?.ref?.current?.focus();
      });

      // 切换/聚焦到 text block 时收起 format / color / link 抽屉。
      // 否则用户切到别的 block（或重新聚焦同一行）时抽屉仍开着，
      // 键盘 + 抽屉同时盖在 block 上视觉非常奇怪。drawerSelectionRef 也清掉
      // 以避免后续回到旧 block 时复用过时选区。
      closeAllDrawers();
    },
  );

  const handleBlocksStartShouldSetResponder = useCallback(
    (event: GestureResponderEvent) => {
      const locationY = event.nativeEvent.locationY;
      const currentEditingId = blockRegistry.focusedId;

      // === cursor-jump fix ===
      // 当用户正在编辑某个 text block（native UITextView 处于 firstResponder 状态）
      // 时，iOS 会把"溢出到 block frame 外、被 native forward 给 RN parent view"的
      // touch event 的 locationY 设置为相对 native UITextView frame 的坐标
      // （而不是相对 blocks view）。这种 locationY 完全失真，不能用于 gap-hit-test。
      //
      // 判别方法：失真的 locationY 会落在 [0, editingBlock.height] 范围内
      // （因为 UITextView 自己 frame 高度 = editingBlock 高度）。
      // 而真正"用户在 editing block 之外的 gap 上 tap"时，locationY 会落在
      // editingBlock.top 之前或 editingBlock.bottom 之后（block view content 坐标）。
      //
      // 所以：editing 中且 locationY 在 [0, editingBlock.height] 内时 → 跳过 gap-focus，
      // 让 UITextView 自己处理这个 tap（这才是用户的真实意图）。
      // 这保留下列合法 gap-focus 场景：
      //   - 没有 editing block 时点 gap 切到 nearest block
      //   - 有 editing block 但用户真点到了该 block 之外的 gap（坐标会落在范围外）
      if (currentEditingId != null) {
        const editingLayout = blockLayouts.current[currentEditingId];
        if (
          editingLayout &&
          locationY >= 0 &&
          locationY <= editingLayout.height
        ) {
          gapFocusBlockIdRef.current = null;
          return false;
        }
      }

      const blockId = getNearestTextBlockIdInGap(
        blocksRef.current,
        blockLayouts.current,
        locationY,
      );
      gapFocusBlockIdRef.current = blockId;
      return blockId != null;
    },
    [blockRegistry],
  );

  const handleBlocksResponderRelease = useCallback(() => {
    const blockId = gapFocusBlockIdRef.current;
    gapFocusBlockIdRef.current = null;

    if (!blockId) return;

    const block = blocksRef.current.find(item => item.id === blockId);
    if (isTextBlock(block)) {
      focusTextBlock(block);
    }
  }, [focusTextBlock]);

  const handleBlocksResponderTerminate = useCallback(() => {
    gapFocusBlockIdRef.current = null;
  }, []);

  const appendAndFocusTextBlock = () => {
    const nextBlock = createTextBlock('');

    pendingTextFocusBlockIdRef.current = nextBlock.id;
    setHasChangesTrue();
    updateBlocks(currentBlocks => [...currentBlocks, nextBlock]);
    setSelectedBlockId(nextBlock.id);
    blockRegistry.setFocusedId(nextBlock.id);
    // 立即推送 block 数据，避免 setFocusedId 在 handle 未注册时设 focusedData=null
    // 导致 toolbar 为空（子组件 mount 后 pushData 也能兜底，但这里更快）。
    blockRegistry.pushData(nextBlock.id, {
      ...nextBlock.data,
      defaultStyle: nextBlock.data.style,
    });
    blockRegistry.pushSelection(nextBlock.id, { start: 0, end: 0 });
    setBlockTextSelection(nextBlock.id, { end: 0, start: 0 });
    setBlockInputTextStyle(nextBlock.id, nextBlock.data.style);
    setFocusRequestKey(value => value + 1);
  };

  // ---- Non-text block cursor handlers ----

  /** 将光标聚焦到非文本块的指定一侧，同时获取键盘焦点。
   *  只显示光标，不触发选中态（选中态由 hidden input backspace 触发）。 */
  const handleFocusNonTextCursor = useCallback(
    (blockId: string, side: 'left' | 'right') => {
      cancelMove();
      // Transfer first responder to the receiver without dismissing the keyboard.
      setFocusedBlockId(null);
      setFocusedNonTextBlockId(blockId);
      setFocusedNonTextSide(side);
      focusHiddenInput();
    },
    [cancelMove, focusHiddenInput, setFocusedBlockId],
  );

  /** hidden input 失焦时清除非文本块光标（键盘关闭时触发）。 */
  const handleHiddenInputBlur = useCallback(() => {
    if (isPreservingNonTextFocus()) return;
    setFocusedNonTextBlockId(null);
    setFocusedNonTextSide(null);
  }, [isPreservingNonTextFocus]);

  /** shared hidden TextInput 的 onKeyPress —— 处理非文本块光标聚焦时的键盘事件。 */
  const handleHiddenInputKeyPress = useCallback(
    (event: { nativeEvent: { key: string } }) => {
      const key = event.nativeEvent.key;
      if (key !== 'Backspace') return;
      if (!focusedNonTextBlockId) return;

      const currentBlocks = blocksRef.current;
      const focusedIndex = currentBlocks.findIndex(
        b => b.id === focusedNonTextBlockId,
      );
      if (focusedIndex < 0) return;

      // --- 光标在 right 侧 + backspace → 选中该块 ---
      if (focusedNonTextSide === 'right') {
        const focusedBlock = currentBlocks[focusedIndex];
        if (focusedBlock && !isBlockDeletable(focusedBlock)) return;
        // 已经选中 + backspace → 删除块
        if (selectedBlockId === focusedNonTextBlockId) {
          // 删除非文本块，在其位置插入空文本块并聚焦
          const emptyBlock = createTextBlock('');
          setHasChangesTrue();
          updateBlocks(blocks => {
            const filtered = blocks.filter(b => b.id !== focusedNonTextBlockId);
            filtered.splice(focusedIndex, 0, emptyBlock);
            return filtered;
          });
          focusTextBlock(emptyBlock, { start: 0, end: 0 });
          return;
        }
        // 首次 backspace → 选中该块
        setSelectedBlockId(focusedNonTextBlockId);
        return;
      }

      // --- 光标在 left 侧 + backspace → 移动到前一块的 right 侧 ---
      if (focusedIndex === 0) {
        // 已经是第一个块，无法再往前
        return;
      }
      const prevBlock = currentBlocks[focusedIndex - 1];
      if (prevBlock.widgetKey === 'text') {
        // 前一块是文本 → 直接编辑前一块（焦点落末尾）
        const previousTextBlock = prevBlock as EditorTextBlock;
        focusTextBlock(previousTextBlock, {
          start: previousTextBlock.data.text.length,
          end: previousTextBlock.data.text.length,
        });
      } else {
        // 前一块也是非文本 → 光标移到其右侧（不设置选中态）
        setFocusedNonTextBlockId(prevBlock.id);
        setFocusedNonTextSide('right');
        focusHiddenInput();
      }
    },
    [
      focusedNonTextBlockId,
      focusedNonTextSide,
      selectedBlockId,
      isBlockDeletable,
      focusHiddenInput,
      focusTextBlock,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  /** hidden input 的 onChangeText —— 非文本块光标聚焦时捕获字符输入，
   *  在光标侧插入包含该字符的文本块并聚焦。 */
  const handleHiddenInputText = useCallback(
    (text: string) => {
      if (!text || !focusedNonTextBlockId) return;

      const currentBlocks = blocksRef.current;
      const focusedIndex = currentBlocks.findIndex(
        b => b.id === focusedNonTextBlockId,
      );
      if (focusedIndex < 0) return;

      const insertIndex =
        focusedNonTextSide === 'left' ? focusedIndex : focusedIndex + 1;
      const newBlock = createTextBlock(text);
      setHasChangesTrue();
      updateBlocks(blocks => {
        const next = [...blocks];
        next.splice(insertIndex, 0, newBlock);
        return next;
      });
      focusTextBlock(newBlock, { start: text.length, end: text.length });
    },
    [
      focusedNonTextBlockId,
      focusedNonTextSide,
      focusTextBlock,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  /** hidden input onSubmitEditing —— Enter 键在光标侧插入空文本块并聚焦。 */
  const handleHiddenInputEnter = useCallback(() => {
    if (!focusedNonTextBlockId) return;

    const currentBlocks = blocksRef.current;
    const focusedIndex = currentBlocks.findIndex(
      b => b.id === focusedNonTextBlockId,
    );
    if (focusedIndex < 0) return;

    const insertIndex =
      focusedNonTextSide === 'left' ? focusedIndex : focusedIndex + 1;
    const emptyBlock = createTextBlock('');
    setHasChangesTrue();
    updateBlocks(blocks => {
      const next = [...blocks];
      next.splice(insertIndex, 0, emptyBlock);
      return next;
    });
    focusTextBlock(emptyBlock, { start: 0, end: 0 });
  }, [
    focusedNonTextBlockId,
    focusedNonTextSide,
    focusTextBlock,
    setHasChangesTrue,
    updateBlocks,
  ]);

  const handleFocusComposerArea = () => {
    const lastBlock = blocksRef.current.at(-1);

    if (isTextBlock(lastBlock)) {
      // 用户点击 trailing composer 区域时，应该在当前末尾追加一个新块
      // 而不是仅把已有最后一段重新聚焦。这样连续输入时可以自然换到下一行。
      appendAndFocusTextBlock();
      return;
    }

    appendAndFocusTextBlock();
  };

  const requestSelectedTextFocus = useMemoizedFn(
    (
      options: {
        preserveInputTextStyle?: boolean;
        /**
         * focus 后延迟恢复的选区（rAF setSelection）。
         * 抽屉 blur 导致原生 input 选区被 collapse，focus 回来后
         * native onChangeSelection 会以 collapsed 覆盖 JS 状态。
         * 用 rAF 在 focus 完成后再调 setSelection 恢复正确选区。
         */
        deferredSelection?: EditorTextSelectionRange | null;
      } = {},
    ) => {
      if (isEditingChildRegion && activeFocusedHandle) {
        const cachedSelection =
          options.deferredSelection ??
          drawerSelectionRef.current ??
          activeFocusedHandle.getSelection?.() ??
          focusedSelection ??
          null;
        const input = activeFocusedHandle.ref?.current ?? getActiveInput();
        if (input) {
          input.focus();
          if (cachedSelection) {
            requestAnimationFrame(() => {
              activeFocusedHandle.setSelection?.(cachedSelection);
            });
          }
        }
        return;
      }

      if (!selectedTextBlock) {
        return;
      }

      const currentSelectedTextBlock =
        getCurrentTextBlock(selectedTextBlock.id) ?? selectedTextBlock;
      const nextSelection = getBlockTextSelection(currentSelectedTextBlock);

      pendingTextFocusBlockIdRef.current = currentSelectedTextBlock.id;
      setBlockTextSelection(currentSelectedTextBlock.id, nextSelection);

      if (!options.preserveInputTextStyle) {
        setBlockInputTextStyle(
          currentSelectedTextBlock.id,
          buildBlockInputTextStyle(currentSelectedTextBlock, nextSelection),
        );
      }

      blockRegistry.setFocusedId(currentSelectedTextBlock.id);
      setFocusRequestKey(value => value + 1);

      // 直接调用 native focus，确保抽屉关闭后键盘能重新弹起。
      // 依赖 isEditingText 状态变化触发 focus effect 在抽屉场景下不靠谱：
      // keepEditingTextOnDrawerBlurRef 阻止了 focusedId 清空，关闭抽屉时
      // setFocusedId(相同 id) 不触发 re-render，focus effect 不会重新执行。
      blockRegistry
        .getRegion(currentSelectedTextBlock.id)
        ?.ref?.current?.focus();

      // deferredSelection：抽屉 blur 导致原生 input 选区被 iOS 自动 collapse，
      // focus 回来后 native onChangeSelection 会以 collapsed 覆盖 JS 状态。
      // 用 rAF 在 focus + handleFocus 完成后再调 native setSelection 恢复正确选区。
      // 与 layout 列 / table cell 路径的 rAF setSelection 模式一致。
      if (options.deferredSelection) {
        const handle = blockRegistry.getRegion(currentSelectedTextBlock.id);
        const sel = options.deferredSelection;
        requestAnimationFrame(() => {
          handle?.ref?.current?.setSelection(sel);
        });
      }
    },
  );

  const restoreSelectedTextSelection = (
    selection: EditorTextSelectionRange | null | undefined,
  ) => {
    if (isEditingChildRegion && activeFocusedHandle && selection) {
      activeFocusedHandle.setSelection(selection);
      blockRegistry.pushSelection(activeFocusedHandle.id, selection);
      return;
    }

    if (!selectedTextBlock || !selection) {
      return;
    }

    const currentSelectedTextBlock =
      getCurrentTextBlock(selectedTextBlock.id) ?? selectedTextBlock;

    setBlockTextSelection(currentSelectedTextBlock.id, selection);
    setBlockInputTextStyle(
      currentSelectedTextBlock.id,
      buildBlockInputTextStyle(currentSelectedTextBlock, selection),
    );

    // 设 flag 让 handleFocus 跳过 stale internalSelectionRef push。
    // blur 导致 internalSelectionRef 被覆盖为 collapsed，handleFocus 会用
    // stale 值覆盖 focusedSelection。真正的选区恢复由 requestSelectedTextFocus
    // 的 deferredSelection + rAF setSelection 完成。
    const handle = blockRegistry.getRegion(currentSelectedTextBlock.id);
    if (handle?.skipNextSelectionPush) {
      handle.skipNextSelectionPush.current = true;
    }
  };

  const handleStopEditingText = useMemoizedFn((blockId: string) => {
    if (keepEditingTextOnDrawerBlurRef.current) {
      return;
    }

    // 抽屉 blur 触发：仅当 registry 仍锚定在该 block 上时清空，避免外部 blur（focus 切到其他 block）误清。
    if (blockRegistry.focusedId === blockId) {
      blockRegistry.setFocusedId(null);
    }
  });

  // ── focusedId 切换时收起抽屉 ────────────────────────────────────
  // 覆盖"Format 抽屉打开后点击另一个 table cell / layout column"场景：
  // cell input 的 onFocus → setFocusedId(newId) 不走 handleSelectBlock，
  // 所以 handleSelectBlock 里的抽屉收起逻辑不会触发。此处用 prevId ref
  // 追踪 focusedId 变化，在**切换到不同 block** 时收起所有抽屉。
  // 注意：同一 block 内的 blur→refocus（如点击 toolbar 按钮）focusedId
  // 不变（null→null 或 id→id），不会误关抽屉。
  const prevFocusedIdForDrawerRef = useRef(activeEditingBlockId);
  useEffect(() => {
    if (prevFocusedIdForDrawerRef.current === activeEditingBlockId) {
      return;
    }
    prevFocusedIdForDrawerRef.current = activeEditingBlockId;

    closeAllDrawers();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在 focusedId 变化时触发
  }, [activeEditingBlockId]);

  const handleCloseTypographyDrawer = () => {
    const cachedSelection = drawerSelectionRef.current ?? activeEditorSelection;

    keepEditingTextOnDrawerBlurRef.current = false;
    restoreSelectedTextSelection(cachedSelection);
    drawerSelectionRef.current = null;
    setTypographyDrawerVisible(false);
    requestSelectedTextFocus({ deferredSelection: cachedSelection });
  };

  // updateSelectedTextStyle: 段落/内容级样式更新（对齐、BIUS 等）
  const updateSelectedTextStyle = useCallback(
    (
      updater: (current: EditorTextStyle) => EditorTextStyle,
      options: {
        scope?: 'block' | 'inline';
        selectionOverride?: EditorTextSelectionRange | null;
      } = {},
    ) => {
      if (!selectedTextBlock) {
        return;
      }

      const currentSelectedTextBlock =
        getCurrentTextBlock(selectedTextBlock.id) ?? selectedTextBlock;
      const effectiveSelection =
        options.selectionOverride ??
        getBlockTextSelection(currentSelectedTextBlock);

      if (!effectiveSelection) {
        return;
      }

      const isCollapsed = effectiveSelection.start === effectiveSelection.end;
      const scope = options.scope ?? 'inline';
      const currentSelectionStyle = isCollapsed
        ? currentSelectedTextBlock.data.style
        : {
            ...getTextStyleAtSelection(
              currentSelectedTextBlock.data.runs,
              effectiveSelection,
              currentSelectedTextBlock.data.style,
            ),
            align: currentSelectedTextBlock.data.style.align,
          };
      const nextTypingStyle = updater(currentSelectionStyle);

      setHasChangesTrue();
      updateBlocks(currentBlocks =>
        currentBlocks.map(block => {
          if (
            block.id !== currentSelectedTextBlock.id ||
            block.widgetKey !== 'text'
          ) {
            return block;
          }
          const textBlock = block as EditorTextBlock;
          return {
            ...textBlock,
            dirty: true,
            data: {
              ...textBlock.data,
              runs:
                scope === 'block' || isCollapsed
                  ? textBlock.data.runs
                  : applyStyleToTextRuns(
                      textBlock.data.runs,
                      effectiveSelection,
                      updater,
                    ),
              style:
                scope === 'block' || isCollapsed
                  ? nextTypingStyle
                  : textBlock.data.style,
            },
          };
        }),
      );

      if (
        isCollapsed &&
        (effectiveSelection.start === 0 ||
          currentSelectedTextBlock.data.text[effectiveSelection.start - 1] ===
            '\n' ||
          (!currentSelectionStyle.bold && nextTypingStyle.bold))
      ) {
        setBlockInputTextStyle(currentSelectedTextBlock.id, nextTypingStyle);
      }
    },
    [
      getCurrentTextBlock,
      getBlockTextSelection,
      selectedTextBlock,
      setBlockInputTextStyle,
      setHasChangesTrue,
      updateBlocks,
    ],
  );

  const textCommandsRef = useRef<TextFormatCommands>(null);
  const textCommandsSession = {
    drawerSelectionRef,
    selectedTextSelection: selectedTextSelection ?? focusedSelection,
    enrichedStyleStates,
    postFocusTypingColorRef,
    keepEditingTextOnDrawerBlurRef,
    setLinkDrawerVisible,
    requestSelectedTextFocus,
  };
  const handleTypographyToggleBold = useMemoizedFn(() =>
    textCommandsRef.current?.handleTypographyToggleBold(),
  );
  const handleTypographyToggleItalic = useMemoizedFn(() =>
    textCommandsRef.current?.handleTypographyToggleItalic(),
  );
  const handleTypographyToggleUnderline = useMemoizedFn(() =>
    textCommandsRef.current?.handleTypographyToggleUnderline(),
  );
  const handleTypographyToggleStrikethrough = useMemoizedFn(() =>
    textCommandsRef.current?.handleTypographyToggleStrikethrough(),
  );
  const applyWholeBlockColor = (color: string | undefined) =>
    textCommandsRef.current?.applyWholeBlockColor(color);
  const applyColorSelectionAware = (color: string | undefined) =>
    textCommandsRef.current?.applyColorSelectionAware(color);
  const handleSubmitLinkCommand = (draft: EditorTextLinkDraft) =>
    textCommandsRef.current?.handleSubmitLink(draft);
  const textBlockRules = widgetRegistry.getByKey('text')?.textBlocks;
  const TextCommands = textBlockRules?.Commands;
  const { TextControls, LinkDrawer, ColorDrawer, InsertBlockDrawer } = useRteEditorUi();

  const handleCloseColorDrawer = () => {
    // 用户没涂色（滑动关闭/点外）→ restore 打开瞬间的 selection 并重算 input style。
    // block.style.color 没变，buildBlockInputTextStyle 会写回老色 baseline。
    finishColorDrawerInteraction('restore');
  };

  const handleOpenColorDrawerFromTypography = useCallback(() => {
    if (!ColorDrawer || (!selectedTextBlock && !isEditingChildRegion)) {
      return;
    }

    cancelMove();

    colorDrawerSourceRef.current = 'format';

    // Typography 抽屉已设了 drawerSelectionRef.current = activeEditorSelection 并置位
    // keepGuard;Color 抽屉共用同一 ref,不需重新设, 但兜底再赋一次以防御 race。
    drawerSelectionRef.current = activeEditorSelection;

    // Format 入口是整段涂色语义：初始色读**整段 block 级 baseline**
    // （block.style.color），而非选区内 runs 实际色 —— 抽屉反映的是「整段当前色」。
    const initialColor = focusedData?.style.color ?? '';
    const initialExistingColor =
      initialColor && !isDefaultTextColor(initialColor) ? initialColor : null;
    setColorDraft(initialColor);
    setColorExistingAtOpen(initialExistingColor);

    // arm keepEditingTextOnDrawerBlurRef 防 onBlur 把 registry.focusedId 误清
    // （TextWidget 依赖 onBlur 走 handleStopEditingText，不清则 toolbar + 抽屉
    // 全部消失）。
    keepEditingTextOnDrawerBlurRef.current = true;
    getActiveInput()?.blur();
    Keyboard.dismiss();
    setTypographyDrawerVisible(false);
    setColorDrawerVisible(true);
  }, [
    ColorDrawer,
    activeEditorSelection,
    cancelMove,
    focusedData?.style.color,
    getActiveInput,
    isEditingChildRegion,
    selectedTextBlock,
    setColorDrawerVisible,
    setColorExistingAtOpen,
    setColorDraft,
    setTypographyDrawerVisible,
  ]);

  /**
   * Color 抽屉的 submit/remove：按 cached selection 分流。
   *
   * - **无选区（collapsed）**：用户没圈选具体文案 → 严格遵循「无事发生」，**直接
   *   return**，不动任何 runs / block.style / native textStorage。这是 Color 抽屉
   *   与 Format 抽屉整块涂色语义的关键差异。
   * - **有选区（range）**：交给 hooks 的 `applyColor` —— 它内部仅对区间 runs 涂色、
   *   `setValue` 回灌 native、并把光标落到 range 末尾，让 typingAttributes 继承末尾
   *   带新色字符，使后续输入也带这个颜色。
   *
   * 注：hooks `applyColor` 原本的 collapsed 路径会把整段涂色，被本处塌缩 guard
   * 截断不再触发，符合用户「collapsed 时不动整段」的诉求。
   */

  /**
   * Color 抽屉出口的统一收尾。
   *
   * **两条决策路径**：
   * 1. 关闭抽屉（onClose）—— 用户没改色，**还原**打开瞬间的 selection 并重算
   *    inputTextStyle（默认段落 baseline color）。selectionMode='restore'。
   * 2. submit / remove（改色）—— **不管 range 还是 collapsed 都**走 preserve-caret：
   *    - range：hooks 已 `setSelection({ start: end, end })` 把 caret 落到 range 末尾（让 native
   *      typingAttributes 继承末尾 run 的 inline color attribute）
   *    - collapsed：applyColorSelectionAware 已调 `setTypingColor(hex)` 直接 attach
   *      typingAttribute，caret 不动
   *
   *    两种情况都**不能再 restore selection、不能再 `buildBlockInputTextStyle` 重算**
   *    （那会把 typing style prop 的 color 重写成 block.style.color = 老色，覆盖 native
   *    已 attach 的 typing color attribute）。
   *
   * 抽屉打开时做了 blur + Keyboard.dismiss，关抽屉后所有路径都必须重新请求 native
   * focus 唤起键盘。
   */
  const finishColorDrawerInteraction = (
    selectionMode: 'restore' | 'preserve-caret' = 'restore',
    /**
     * 显式传入 focus 后要恢复的选区。
     * 'preserve-caret'（涂色 save）路径必须传 —— 因为
     * applyColorSelectionAware 的 range 分支会通过 drawerSetSelection
     * 把 drawerSelectionRef 污染成 collapsed (end, end)。
     * 如果不传，cachedSelection 会读到 collapsed 值，导致选区丢失。
     */
    explicitDeferredSelection?: EditorTextSelectionRange | null,
  ) => {
    keepEditingTextOnDrawerBlurRef.current = false;

    // 在清空 drawerSelectionRef 前捕获选区。
    // 注意：'preserve-caret' 路径的 drawerSelectionRef 可能已被
    // applyColorSelectionAware 改成 collapsed，需通过 explicitDeferredSelection
    // 显式传入原始 range。
    const cachedSelection =
      explicitDeferredSelection ??
      drawerSelectionRef.current ??
      activeEditorSelection;

    if (selectionMode === 'restore') {
      restoreSelectedTextSelection(cachedSelection);
    }
    // selectionMode === 'preserve-caret'：跳过 restoreSelectedTextSelection ——
    // hooks applyColor 已设好 caret 位置 (range.end)，native typingAttributes
    // 已正确继承末尾字符颜色；任何 setBlockInputTextStyle/buildBlockInputTextStyle
    // 都会把 color prop 重置为 block.style.color（老色），覆盖 native attribute。

    // 设 flag 让 handleFocus 跳过 stale internalSelectionRef push。
    // 真正的选区恢复通过 requestSelectedTextFocus 的 deferredSelection + rAF 完成。
    if (selectedTextBlock) {
      const handle = blockRegistry.getRegion(selectedTextBlock.id);
      if (handle?.skipNextSelectionPush) {
        handle.skipNextSelectionPush.current = true;
      }
    }

    drawerSelectionRef.current = null;
    setColorExistingAtOpen(null);
    setColorDrawerVisible(false);
    requestSelectedTextFocus({
      preserveInputTextStyle: true,
      deferredSelection: cachedSelection,
    });
  };

  const handleSubmitColor = (color: string) => {
    const trimmed = color.trim();
    const isFormatEntry = colorDrawerSourceRef.current === 'format';

    if (isFormatEntry) {
      // Format 抽屉：整段涂色，不看光标/选区，整块 block.style + runs 统一改色。
      applyWholeBlockColor(trimmed || undefined);
      pushRecentColor(color);
      // 整段改色后 block.style.color 已变，toolbar 下划线由 toolbarInlineStyle
      // 自然反映，无需 typingColorOverride 镜像。
      setTypingColorOverrideEntry(null);
      finishColorDrawerInteraction('preserve-caret');
      return;
    }

    // 关键：在调 applyColorSelectionAware 前快照原始选区。
    // applyColorSelectionAware 在 range 路径会通过 drawerSetSelection 把
    // drawerSelectionRef 污染成 collapsed (end, end)，若此处不提前捕获，
    // 后续 finishColorDrawerInteraction 读到的 cachedSelection 就是 collapsed。
    const originalSelection =
      drawerSelectionRef.current ?? activeEditorSelection;
    const cachedSelection = originalSelection;
    const isCollapsedAtSubmit =
      cachedSelection != null && cachedSelection.start === cachedSelection.end;

    applyColorSelectionAware(trimmed || undefined);
    pushRecentColor(color);

    // collapsed 分支：native typingAttributes 已 setTypingColor，React state 不会感知
    // （block.style.color 还是老 baseline），用 typingColorOverride 镜像新色给
    // toolbar 下划线即时反馈。range 分支：applyColor 已改 runs，下次 render
    // toolbarInlineStyle 自然反映新色，不需要 override。为避免 range 提交后
    // 旧的 collapsed-override 残留，submit 时总是先清；collapsed 分支紧接着 set 新值
    // 覆写。
    //
    // override 携带 binding context（blockId/start/end/textLength），借助
    // effectiveTypingColorOverride 在切块/caret 移动/输入字符时自动失效。
    if (isCollapsedAtSubmit && trimmed && selectedTextBlock) {
      setTypingColorOverrideEntry({
        blockId: selectedTextBlock.id,
        start: cachedSelection?.start ?? null,
        end: cachedSelection?.end ?? null,
        textLength: selectedTextBlock.data.text.length,
        color: trimmed,
      });
    } else {
      setTypingColorOverrideEntry(null);
    }

    // range 分支由 hooks 设好 caret-at-end + inline color attribute，
    // collapsed 分支由 setTypingColor 写好 typingAttributes ——
    // 两者都必须走 preserve-caret 不重算 inputStyle；任何 buildBlockInputTextStyle
    // 都会把 color prop 重置为 block.style.color（老色），覆盖 native attribute。
    //
    // 显式传 originalSelection 作为 deferredSelection：涂色后用户期望看到
    // 高亮的原始选区（{start, end}）而非 caret-at-end。applyColorSelectionAware
    // 的 range 分支已把 native caret 移到 range 末尾以让 typingAttributes 继承
    // 末尾色，但 focus 回到 input 后由 finishColorDrawerInteraction 通过
    // rAF setSelection 把选区恢复成原始 range。
    finishColorDrawerInteraction('preserve-caret', originalSelection);
  };

  const handleRemoveColor = () => {
    // 同 handleSubmitColor：在调 applyColorSelectionAware 前快照原始选区，
    // 避免 range 路径被 drawerSetSelection 污染。
    const originalSelection =
      drawerSelectionRef.current ?? activeEditorSelection;
    const isCollapsedAtRemove =
      originalSelection != null &&
      originalSelection.start === originalSelection.end;

    if (colorDrawerSourceRef.current === 'format') {
      // Format 抽屉：整段清色（block.style + runs 统一回到默认 baseline）。
      applyWholeBlockColor(undefined);
      setTypingColorOverrideEntry(null);
    } else {
      // 工具栏入口：移除选区颜色，回到块的默认颜色
      const blockColor = selectedTextBlock?.data.style.color;
      applyColorSelectionAware(blockColor);
      if (isCollapsedAtRemove && selectedTextBlock) {
        setTypingColorOverrideEntry({
          blockId: selectedTextBlock.id,
          start: originalSelection?.start ?? null,
          end: originalSelection?.end ?? null,
          textLength: selectedTextBlock.data.text.length,
          color: blockColor ?? '#000000',
        });
      } else {
        setTypingColorOverrideEntry(null);
      }
    }
    // range / collapsed 一致：setTypingColor 已设好 typingAttributes，
    // 必须走 preserve-caret，避免重算 inputStyle 重新落老色。
    finishColorDrawerInteraction('preserve-caret', originalSelection);
  };

  const handleBlockLayout = useCallback(
    (blockId: string, event: LayoutChangeEvent) => {
      const { height, y } = event.nativeEvent.layout;

      const currentLayout = blockLayouts.current[blockId];
      if (
        currentLayout &&
        Math.abs(currentLayout.height - height) < 0.5 &&
        Math.abs(currentLayout.y - y) < 0.5
      ) {
        return;
      }
      blockLayouts.current[blockId] = { height, y };
    },
    [],
  );

  const restoreInsertionFocus = (
    target: ContentInsertionTarget | null,
    cursorBlockId: string | null,
    cursorSide: 'left' | 'right' | null,
  ) => {
    if (target) {
      target.restoreFocus();
    } else if (
      cursorBlockId &&
      blocksRef.current.some(block => block.id === cursorBlockId)
    ) {
      setFocusedNonTextBlockId(cursorBlockId);
      setFocusedNonTextSide(cursorSide);
      focusHiddenInput();
    } else {
      requestSelectedTextFocus();
    }
  };

  const handleInsertAsync = async (produce: () => Promise<EditorBlock[]>) => {
    const target = captureInsertionTarget();
    if (target === undefined) return;
    const cursorBlockId = focusedNonTextBlockId;
    const cursorSide = focusedNonTextSide;
    // iOS can hide the keyboard for the picker without blurring this input.
    // Release RN's focus first so refocusing after dismissal sends a native command.
    if (cursorBlockId) hiddenTextInputRef.current?.blur();
    const newBlocks = await produce();
    if (!newBlocks.length) {
      restoreInsertionFocus(target, cursorBlockId, cursorSide);
      return;
    }
    insertBlocksAtCurrentLocation(newBlocks, {
      appendAfterCurrentBlock: true,
      cursorFocusBlockId: cursorBlockId,
      ensureTrailingTextBlock: true,
      focusTrailingTextBlock: true,
      revealFocusedText: true,
      target,
    });
  };

  const handleInsertTextBlockDirect = () => {
    const target = captureInsertionTarget();
    if (target === undefined) return;
    blockInsertionRef.current = {
      target,
      cursorBlockId: focusedNonTextBlockId,
      cursorSide: focusedNonTextSide,
    };
    // 打开 block 类型选择抽屉，而不是直接插入文本块
    // 与 Format 抽屉一致：先 blur native input 再 dismiss keyboard，
    // 确保 iOS 上 first responder 彻底释放，键盘不残留。
    if (focusedNonTextBlockId) hiddenTextInputRef.current?.blur();
    else getActiveInput()?.blur();
    Keyboard.dismiss();
    blockRegistry.setFocusedId(null);
    setBlockInsertDrawerVisible(true);
  };

  const handleInsertBlockType = (
    type: InsertBlockType,
    sourceNode?: RichTextNode,
    ...additionalNodes: RichTextNode[]
  ) => {
    const inserted = [sourceNode, ...additionalNodes].map(node =>
      widgetRegistry.createBlockFromInsert(type, node),
    );
    const blocks = inserted.filter(block => block !== undefined);
    if (blocks.length !== inserted.length) return;

    const insertion = blockInsertionRef.current;
    const selectInsertedBlock =
      widgetRegistry.getInsertOption(type)?.selectAfterInsert;
    blockInsertionRef.current = null;
    insertBlocksAtCurrentLocation(blocks, {
      appendAfterCurrentBlock: true,
      cursorFocusBlockId: insertion?.cursorBlockId,
      cursorSide: insertion?.cursorSide ?? undefined,
      ensureTrailingTextBlock: true,
      focusTrailingTextBlock: !selectInsertedBlock,
      selectInsertedBlock,
      target: insertion?.target ?? null,
    });

    setBlockInsertDrawerVisible(false);
  };

  const handleBlockInsertDrawerClosed = () => {
    const insertion = blockInsertionRef.current;
    blockInsertionRef.current = null;
    if (insertion)
      restoreInsertionFocus(
        insertion.target,
        insertion.cursorBlockId,
        insertion.cursorSide,
      );
  };

  const handleIndent = useMemoizedFn((delta: 1 | -1) => {
    widgetRegistry.getByKey('text')?.textBlocks?.indent?.(
      {
        isEditingChildRegion,
        activeFocusedHandle,
        drawerSelectionRef,
        selectedTextBlock,
        getCurrentTextBlock,
        blocks: blocksRef.current,
        setHasChangesTrue,
        updateBlocks,
        activeEditingBlockId,
        selectedTextSelection,
        setBlockTextSelection,
        getActiveInput,
        typographyDrawerVisible,
        colorDrawerVisible,
        linkDrawerVisible,
        blockRegistry,
        setFocusRequestKey,
      },
      delta,
    );
  });

  const handleSelectAlign = (align: EditorTextAlign) => {
    if (!selectedTextBlock && !isEditingChildRegion) {
      return;
    }

    // 任意抽屉（Format / Color / Link）可见时视为固定逻辑：**不**重新 focus input，
    // 避免调原生 setTextAlignment/focus 后键盘升起盖住抽屉（用户的核心诉求：
    // 抽屉没关就不出键盘）。关抽屉时 handleCloseXxxDrawer 会 requestSelectedTextFocus
    // 自动重 focus。
    const anyDrawerVisible =
      typographyDrawerVisible || colorDrawerVisible || linkDrawerVisible;

    // 编辑中：调原生 setTextAlignment 让原生排版立即变化，同时同步
    // block.style.align。否则只改 native 不改 state，后续 handleIndent 调
    // buildNativeEnrichedHtmlFromTextBlock(nextBlock) 时仍用旧 align 序列化，
    // setValue 后原生对齐被压回旧值（"点靠左再点 indent 又居中"就是这个 bug）。
    if (isToolbarActive && getActiveInput()) {
      // 嵌套输入（table cell / layout column / collapsible）没有可用的顶层
      // selectedTextBlock。必须通过当前 focused controller 同步 RState 和 native；
      // 否则会改到残留选中的顶层块，或只改 native 而没有持久化当前嵌套区域。
      if (isEditingChildRegion) {
        if (activeFocusedHandle?.setTextAlignment) {
          if (!anyDrawerVisible) {
            activeFocusedHandle.focus?.();
          }
          activeFocusedHandle.setTextAlignment(align);
          return;
        }

        // 先 focus 再 setTextAlignment，确保 native 命令生效
        if (!anyDrawerVisible) {
          getActiveInput()?.focus();
        }
        getActiveInput()?.setTextAlignment(align);
        return;
      }

      updateSelectedTextStyle(current => ({ ...current, align }), {
        scope: 'block',
      });
      getActiveInput()?.setTextAlignment(align);
      // 仅 toolbar（无抽屉）需要 focus 回编辑器；抽屉里跳过，键盘不弹起。
      if (!anyDrawerVisible) {
        getActiveInput()?.focus();
      }
      return;
    }

    // 非编辑：以 block 为 scope 更新整段 style.align。
    updateSelectedTextStyle(current => ({ ...current, align }), {
      scope: 'block',
    });
    if (!anyDrawerVisible) {
      requestSelectedTextFocus({ preserveInputTextStyle: true });
    }
  };

  const handleDeleteBlockById = useMemoizedFn((targetId: string) => {
    const selectedTarget = blocksRef.current.find(
      block => block.id === targetId,
    );
    if (!selectedTarget || !isBlockDeletable(selectedTarget)) {
      return false;
    }

    // 删除后光标落点：优先下一块左边，末尾则前一块右边
    let targetBlock: EditorBlock | null = null;
    let targetSide: 'left' | 'right' = 'left';

    setHasChangesTrue();
    updateBlocks(currentBlocks => {
      const index = currentBlocks.findIndex(block => block.id === targetId);

      if (index < 0) {
        return currentBlocks;
      }

      const filteredBlocks = currentBlocks.filter(
        block => block.id !== targetId,
      );

      if (!filteredBlocks.length) {
        const fallbackBlocks = createEditorBlocksFromBodyJson(
          '',
          '',
          widgetRegistry,
        );
        targetBlock = fallbackBlocks[0] ?? null;
        return fallbackBlocks;
      }

      // 下一块存在 → 光标在它左边；否则前一块右边
      if (index < filteredBlocks.length) {
        targetBlock = filteredBlocks[index];
        targetSide = 'left';
      } else {
        targetBlock = filteredBlocks[filteredBlocks.length - 1];
        targetSide = 'right';
      }

      return filteredBlocks;
    });

    if (!targetBlock) {
      setSelectedBlockId(null);
      setFocusedNonTextBlockId(null);
      setFocusedNonTextSide(null);
      return true;
    }

    const resolved = targetBlock as EditorBlock;

    if (isTextBlock(resolved)) {
      const textBlock = resolved;
      const sel =
        targetSide === 'left'
          ? { start: 0, end: 0 }
          : {
              start: textBlock.data.text.length,
              end: textBlock.data.text.length,
            };
      setSelectedBlockId(null);
      setFocusedNonTextBlockId(null);
      setFocusedNonTextSide(null);
      focusTextBlock(textBlock, sel);
    } else {
      // 非文本块：清除选中态和光标态，显示新光标
      setSelectedBlockId(null);
      setFocusedNonTextBlockId(resolved.id);
      setFocusedNonTextSide(targetSide);
      focusHiddenInput();
    }
    return true;
  });

  const handleDeleteSelected = useMemoizedFn(() => {
    // 非文本块有光标（左右侧）时也能删除
    const targetId = selectedBlockId ?? focusedNonTextBlockId;
    if (targetId) handleDeleteBlockById(targetId);
  });

  const handleCloseLinkDrawer = () => {
    const cachedSelection = drawerSelectionRef.current ?? activeEditorSelection;

    keepEditingTextOnDrawerBlurRef.current = false;
    restoreSelectedTextSelection(cachedSelection);
    drawerSelectionRef.current = null;
    setLinkDrawerVisible(false);
    // 不重置 linkDrawerIsEditing：关闭动画期间保持 title 不闪，
    // 下次 onEditLink 会重新设置正确的值。
    requestSelectedTextFocus({ deferredSelection: cachedSelection });
  };

  // 段落级 BIUS 禁用规则：**只有在 Format 抽屉触发过该 BIUS（appliedInlineStyle），
  // 或 heading 段（题目级自动 bold）时，才 disable 对应 toolbar tile**。
  //
  // **关键点：toolbar 与抽屉的区分**
  // - toolbar BIUS 是 **inline range toggle**（改内容级 attribute）—— 用户选了任何
  //   range（含全选），按 S 就是改**内容**的 S（合法、可再按 S 反选）。
  // - 抽屉 BIUS 由 **段落级**（applyWholeBlockUniformStyle）触发 —— React state
  //   `block.appliedInlineStyle[key] === true` 才算"段落级激活"。
  //
  // 为什么不能读 `uniformBlockStyle`（整段 runs 是否一致）—— 它无法区分"用户通过
  // toolbar 全选按 S 把整段都加了 S"（合法内容）和"用户在抽屉里按了 S 给整段加
  // 段落级 S"。前者应允许反选；后者应禁用、引导去抽屉取消。
  //
  // 为什么 heading 段无论 appliedInlineStyle 如何都禁 B —— 抽屉里切 title/heading/
  // subheading 也是一种段落级"加粗"行为，heading 段在 native 端本身就有 paragraph-
  // bold 属性，叠加 inline B 会触发 iOS UIFont 字重 fallback + native onChangeHtml
  // 误 OR format bitmask（underline/strike 在 buildInlineStyleString 不输出 CSS，
  // 仅靠 format 持久化，OR 出来就还原不回去）。
  // toolbar props：toolbar 从 context 自给自足（useFocusedRegion + useFocusedRegionData），
  // 只需要传入编辑器级回调和抽屉可见性。
  const toolbarProps = {
    canMoveBlockUp,
    canMoveBlockDown,
    onMoveBlock: canReorderBlocks ? moveSelectedBlock : undefined,
    isTypographyActive: typographyDrawerVisible,
    isColorActive: colorDrawerVisible,
    isLinkActive: linkDrawerVisible,
    typingColorOverride: effectiveTypingColorOverride,
    onEditColor: ColorDrawer ? () => {
      cancelMove();
      // blur 只为消除 responder 争抢；arm keepEditingTextOnDrawerBlurRef 防 onBlur
      // 把 registry.focusedId 误清（TextWidget 依赖 onBlur 走 handleStopEditingText）。
      keepEditingTextOnDrawerBlurRef.current = true;
      colorDrawerSourceRef.current = 'toolbar';
      drawerSelectionRef.current = activeEditorSelection;
      // toolbar 入口：用 caret 位置的 inline color 预填色盘（collapsed 时为
      // caret 前字符色，range 时为区间 run 交集色）。与 format 入口读 block.style
      // baseline 不同——toolbar 反映「当前位置的真色」。
      if (focusedData) {
        const caretSelection = activeEditorSelection ?? {
          start: focusedData.text.length,
          end: focusedData.text.length,
        };
        const caretColor =
          effectiveTypingColorOverride ??
          getToolbarInlineColorAtSelection(
            focusedData.runs,
            caretSelection,
            focusedData.style,
          );
        const initialColor =
          caretColor && !isDefaultTextColor(caretColor) ? caretColor : '';
        // Remove 按钮：只要 inline run 颜色与块颜色不同就显示（包括黑色）
        const blockColor = focusedData.style.color;
        const inlineDiffersFromBlock = caretColor && caretColor !== blockColor;
        const initialExistingColor = inlineDiffersFromBlock ? caretColor : null;
        setColorDraft(initialColor);
        setColorExistingAtOpen(initialExistingColor);
      }
      getActiveInput()?.blur();
      Keyboard.dismiss();
      setColorDrawerVisible(true);
    } : undefined,
    onEditLink: LinkDrawer ? () => {
      cancelMove();
      // arm keepEditingTextOnDrawerBlurRef，防下面 blur 触发 onBlur 把 registry.focusedId 误清
      // （会同时让抽屉内 activeBlock lookup 失败、TextWidget.isEditingText=false）。
      keepEditingTextOnDrawerBlurRef.current = true;
      // table cell 的选区可能不在 activeEditorSelection 中（TextWidget 通过嵌套 input
      // 的 controller 管理选区，
      // internalSelectionRef 管理选区），从 handle 直接获取作为兜底。
      const handleSelection =
        activeEditorSelection ??
        (isEditingChildRegion
          ? (blockRegistry
              .getRegion(activeEditingBlockId ?? '')
              ?.getSelection?.() ?? null)
          : null);
      drawerSelectionRef.current = handleSelection;
      // 先 blur native input + dismiss keyboard，防止两个 responder 并存
      getActiveInput()?.blur();
      Keyboard.dismiss();
      // 判断是编辑已有链接还是新建链接（决定 Remove Link 按钮是否显示）
      // 优先用 selectedTextBlock，fallback 到 editingTextBlock，最后 fallback 到第一个 text block
      const activeBlock =
        selectedTextBlock ??
        (activeEditingBlockId
          ? document.getBlock(activeEditingBlockId)
          : null) ??
        (isEditingChildRegion
          ? null
          : blocksRef.current.find(b => b.widgetKey === 'text'));
      const cachedSelection =
        drawerSelectionRef.current ?? activeEditorSelection;
      const runs = isTextBlock(activeBlock)
        ? activeBlock.data.runs
        : focusedData?.runs;
      if (runs) {
        const plainText = runs.map(r => r.text).join('');
        // 优先用 cachedSelection，fallback 到整个段落
        let normStart = 0;
        let normEnd = plainText.length;
        if (cachedSelection) {
          const { start: s, end: e } = cachedSelection;
          normStart = Math.min(s, e, plainText.length);
          normEnd = Math.max(s, e, plainText.length);
        }
        // collapsed 时用 start-1 查找前一字符（与 getLinkAtSelection 对齐），
        // 避免光标在 link 末尾时 toolbar 亮但抽屉显示 Insert。
        const lookupStart =
          normStart === normEnd ? Math.max(0, normStart - 1) : normStart;
        let offset = 0;
        const selectedRuns = runs.filter(r => {
          const runStart = offset;
          offset += r.text.length;
          return runStart < normEnd && runStart + r.text.length > lookupStart;
        });
        const linkRun = selectedRuns.find(r => r.link);
        // toolbar Link 按钮的逻辑：光标在 link 内部就亮（不要求非 collapsed），
        // 抽屉标题和 Remove Link 应保持一致。
        const hasExistingLink = cachedSelection && linkRun != null;
        if (hasExistingLink) {
          setLinkDrawerIsEditing(true);
        } else {
          setLinkDrawerIsEditing(false);
        }
        // 用选中文本和已有链接填充 link draft
        if (cachedSelection) {
          const selStart = Math.min(cachedSelection.start, cachedSelection.end);
          const selEnd = Math.max(cachedSelection.start, cachedSelection.end);
          let selectedText = plainText.slice(selStart, selEnd);
          // 编辑链接时使用完整文本，包括同一链接中格式不同的多个 runs。
          if (linkRun) {
            const range = getLinkRangeAtSelection(runs, cachedSelection);
            selectedText = range
              ? plainText.slice(range.start, range.end)
              : linkRun.text;
          }
          setLinkDraft({
            ...linkRun?.link,
            text: selectedText,
            url: linkRun?.link?.url ?? '',
          });
        } else {
          setLinkDraft({ text: '', url: '' });
        }
      } else {
        setLinkDrawerIsEditing(false);
        setLinkDraft({ text: '', url: '' });
      }
      setLinkDrawerVisible(true);
    } : undefined,
    onEditTypography: () => {
      cancelMove();
      // arm keepEditingTextOnDrawerBlurRef，防下面 blur 触发 onBlur 把 registry.focusedId 误清
      // （会让 Format 抽屉内部针对 text block 的指令全部生效不了）。
      keepEditingTextOnDrawerBlurRef.current = true;
      drawerSelectionRef.current = activeEditorSelection;
      getActiveInput()?.blur();
      Keyboard.dismiss();
      setTypographyDrawerVisible(true);
    },
    onIndent: () => handleIndent(1),
    onInsertBlock: InsertBlockDrawer ? handleInsertTextBlockDirect : undefined,
    onInsertAsync: handleInsertAsync,
    onOutdent: () => handleIndent(-1),
  };

  const handleRemoveLink = () => {
    const cachedSelection = drawerSelectionRef.current ?? activeEditorSelection;

    if (!selectedTextBlock && !isEditingChildRegion) {
      return;
    }
    if (!cachedSelection) {
      return;
    }

    const removeTarget =
      selectedTextBlock ??
      (activeEditingBlockId ? document.getBlock(activeEditingBlockId) : null);

    if (isEditingChildRegion && activeFocusedHandle) {
      const data = activeFocusedHandle.getData();
      const linkRange = getLinkRangeAtSelection(data.runs, cachedSelection);
      const resolvedRange = linkRange ?? cachedSelection;
      const nextRuns = removeLinkFromTextRuns(data.runs, resolvedRange);
      const nextData = { ...data, runs: nextRuns };

      setHasChangesTrue();
      activeFocusedHandle.updateData?.({ runs: nextRuns });
      activeFocusedHandle.replaceDocument?.(nextData, cachedSelection);
      blockRegistry.pushData(
        activeFocusedHandle.id,
        activeFocusedHandle.getData(),
        activeFocusedHandle,
      );
      drawerSelectionRef.current = null;
      setLinkDrawerVisible(false);
      setLinkDrawerIsEditing(false);
      requestSelectedTextFocus();
      return;
    }

    if (!removeTarget) {
      return;
    }

    if (!isTextBlock(removeTarget)) {
      return;
    }

    const linkRange = getLinkRangeAtSelection(
      removeTarget.data.runs,
      cachedSelection,
    );
    const resolvedRange = linkRange ?? cachedSelection;

    const input = getActiveInput();
    if (input) {
      keepEditingTextOnDrawerBlurRef.current = false;
      const data = removeTarget.data;
      input.replaceDocument(
        { ...data, runs: removeLinkFromTextRuns(data.runs, resolvedRange) },
        cachedSelection,
      );
      input.focus();
    }

    setHasChangesTrue();
    updateBlocks(currentBlocks =>
      currentBlocks.map(block =>
        block.id === removeTarget.id && block.widgetKey === 'text'
          ? {
              ...(block as EditorTextBlock),
              dirty: true,
              data: {
                ...(block as EditorTextBlock).data,
                runs: removeLinkFromTextRuns(
                  (block as EditorTextBlock).data.runs,
                  resolvedRange,
                ),
              },
            }
          : block,
      ),
    );
    drawerSelectionRef.current = null;
    setLinkDrawerVisible(false);
    setLinkDrawerIsEditing(false);
    requestSelectedTextFocus();
  };

  // ---------------------------------------------------------------------------
  // undo / redo
  //
  // history hook 维护 past/future 栈（纯 React state），但 editor 还有一份
  // 原生文本缓冲区也需要同步。
  //
  // 策略：回滚 RState 后，仅同步**当前正在编辑**的那个 text block 的
  // native textStorage —— 其它（非编辑态）块下次 onFocus 时 EnrichedInput 会
  // 从 RState-derived defaultHtml 自然重读，无须强行 push。
  //
  // 边界处理：若回滚后当前 editing block 已不存在（被 undo 删除 / split 走），
  // 解除编辑态（registry.setFocusedId = null、setSelectedBlockId = null）。
  // selection reset 到块开头避免 caret 跑到已不存在的位置。
  // ---------------------------------------------------------------------------

  /**
   * 把一次 blocks 回滚应用到 RState + 同步 native textStorage。
   * 调用方已经从 history 拿到 nextBlocks（或 null）。
   *
   * **目标 block 的信号源**：`blockRegistry.focusedId`（即 activeEditingBlockId）
   * 是权威 source of truth。registry 由 TextWidget
   * 在 onFocus 时主动 `setFocusedId`，不受抽屉 blur 链路干扰。
   */
  const applyHistoryRollback = useCallback(
    (nextBlocks: EditorBlock[]) => {
      // 当前编辑中的 block（registry 权威信号源）
      const prevEditingTextBlockId = activeEditingBlockId;
      const prevBlocks = blocksRef.current;
      const currentById = new Map(prevBlocks.map(block => [block.id, block]));
      const isOrderOnlyChange =
        prevBlocks.length === nextBlocks.length &&
        nextBlocks.some((block, index) => block.id !== prevBlocks[index]?.id) &&
        nextBlocks.every(block => isEqual(currentById.get(block.id), block));
      if (isOrderOnlyChange) {
        // Reordering history changes no native HTML. Retain the live widget data,
        // focus and nested region rather than using content rollback fallbacks.
        const reordered = nextBlocks.map(block => currentById.get(block.id)!);
        prepareMove();
        document.replace(reordered);
        setHasChangesTrue();
        return;
      }
      const previousFocusedHandle = prevEditingTextBlockId
        ? blockRegistry.getRegion(prevEditingTextBlockId)
        : undefined;
      const previousFocusedSelection = previousFocusedHandle?.getSelection?.();
      const contentPosition =
        previousFocusedHandle?.commands.captureInsertionTarget?.(
          previousFocusedSelection ?? null,
        );

      document.replace(
        nextBlocks.map(block => {
          const previous = currentById.get(block.id);
          return previous && isEqual(previous, block) ? previous : block;
        }),
      );
      setHasChangesTrue();

      // Mounted native inputs read defaultValue only once. Sync changed root
      // inputs even after the keyboard has blurred or focus has moved.
      requestAnimationFrame(() => {
        for (const nextBlock of nextBlocks) {
          if (!isTextBlock(nextBlock)) continue;
          const previousBlock = currentById.get(nextBlock.id);
          if (!previousBlock || isEqual(previousBlock.data, nextBlock.data))
            continue;
          const region = blockRegistry.getRegion(nextBlock.id);
          region?.replaceDocument?.(
            nextBlock.data,
            region.getSelection() ?? undefined,
          );
        }
      });

      if (contentPosition) {
        // The content owner rebuilds its native regions from the rolled-back subtree.
        // Retain its focus identity until that replacement has mounted.
        blockRegistry.setFocusedId(prevEditingTextBlockId);
        requestAnimationFrame(() => contentPosition.restoreFocusAfterHistory());
        return;
      }

      // 检查 editing text block 在新 blocks 中是否仍存在 / 仍是 text 类型。
      let rolledBackEditingBlock: EditorTextBlock | null =
        prevEditingTextBlockId
          ? (nextBlocks.find(
              (block): block is EditorTextBlock =>
                block.id === prevEditingTextBlockId && isTextBlock(block),
            ) ?? null)
          : null;

      // split-undo 场景修补:
      // split 时 beforeBlock 复用原 block.id,afterBlock 是全新 id,焦点切到 afterBlock;
      // undo 合并回原块后 nextBlocks 只剩 beforeBlock.id。此时 prevEditingTextBlockId
      //(= afterBlock.id) 找不到 → 原逻辑直接 setEditing(null) → 键盘 dismiss、
      // 光标丢失(用户报告:"split 到新行 undo 光标消失、键盘收起")。
      //
      // 启发式 fallback:用 prevId 在 **回滚前** prevBlocks 中的 index,在 nextBlocks 中
      //   1) 同 index-1 位(before=原 id 的常见 split:行末/行中)
      //   2) 同 index 位(若 split 是「行首 → before=空块+新id、after=原id」极少数边界)
      // 的第一个 text 块。caret 落在该块文本末尾 —— 含义直觉:"我刚 split 出去的内容
      // 被并回来了,光标落在合并点(块尾)继续编辑"。
      if (!rolledBackEditingBlock && prevEditingTextBlockId != null) {
        const prevIndex = prevBlocks.findIndex(
          b => b.id === prevEditingTextBlockId,
        );
        if (prevIndex !== -1) {
          const candidates = [prevIndex - 1, prevIndex]
            .filter(i => i >= 0 && i < nextBlocks.length)
            .map(i => nextBlocks[i])
            .filter((b): b is EditorTextBlock => isTextBlock(b));
          rolledBackEditingBlock = candidates[0] ?? null;
        }
      }

      if (!rolledBackEditingBlock) {
        // 当前编辑块已不存在 —— 解除编辑态，避免 caret 指向失效位置。
        blockRegistry.setFocusedId(null);
        setSelectedBlockId(currentSelectedId =>
          currentSelectedId &&
          !nextBlocks.some(block => block.id === currentSelectedId)
            ? null
            : currentSelectedId,
        );
        return;
      }

      if (rolledBackEditingBlock.id !== prevEditingTextBlockId) {
        // caret fallback 改了目标块 —— 完整切焦点到 fallback 块,否则 setValue
        // 作用在已 unmount 的旧 input 上无效,键盘会 dismiss。直接调
        // setEditing/setSelected/setBlockSelection + RAF focus/setvalue,等价于
        // focusTextBlock 的内部步骤,但避免把 focusTextBlock 加进 useCallback deps
        //(它是 inline function, 加进 deps 会触发 eslint react-hooks/preserve-
        // manual-memoization 错误)。
        const caretEnd = rolledBackEditingBlock.data.text.length;
        const nextSelection: EditorTextSelectionRange = {
          end: caretEnd,
          start: caretEnd,
        };
        setSelectedBlockId(rolledBackEditingBlock.id);
        blockRegistry.setFocusedId(rolledBackEditingBlock.id);
        setBlockTextSelection(rolledBackEditingBlock.id, nextSelection);
        setBlockInputTextStyle(
          rolledBackEditingBlock.id,
          buildBlockInputTextStyle(rolledBackEditingBlock, nextSelection),
        );
        syncCollapsedTypingStyle(rolledBackEditingBlock.id, nextSelection);
        setFocusRequestKey(value => value + 1);

        requestAnimationFrame(() => {
          getActiveInput()?.focus();
          getActiveInput()?.replaceDocument(
            rolledBackEditingBlock!.data,
            nextSelection,
          );
        });
        return;
      }

      // 把回滚后的 html 推回当前 native textStorage，避免视觉停留在回滚前。
      // 先记录回滚前的 caret 位置:若仍在回滚后 text 长度范围内则保留,
      // 否则（undo 后内容变短）clamp 到块尾。避免「光标总是跳回 0」。
      const prevSelection = getBlockTextSelection(rolledBackEditingBlock);
      const textLength = rolledBackEditingBlock.data.text.length;
      const caretEnd =
        prevSelection != null
          ? Math.min(prevSelection.end, textLength)
          : textLength;
      const caretStart =
        prevSelection != null
          ? Math.min(prevSelection.start, caretEnd)
          : caretEnd;

      requestAnimationFrame(() => {
        getActiveInput()?.setSelection({ start: caretStart, end: caretEnd });
        setBlockTextSelection(rolledBackEditingBlock.id, {
          end: caretEnd,
          start: caretStart,
        });
        // **修复**: 主路径(目标块未变)需要同步 inputTextStyle, 让 React 把
        // 回滚后的 heading baseline (fontSize/bold) 重新 prop 推给 native
        // EditorEnrichedTextInput 的 typingAttributes/视觉。否则只 setValue
        // 推 HTML 而 inputTextStyle 仍停留在回滚前的 heading, native 更新 props
        // 时屏幕视觉停留在旧 fontSize。与 fallback 路径(目标块改变时)对称。
        //
        // **注意**: 这里只能用 setBlockInputTextStyle (只改 inputTextStyles state),
        // 不能用 syncCollapsedTypingStyle —— 后者会 updateBlocks 把 caret 处的
        // inline style (heading 段内 run 的 bold=700/fontSize=30) merge 进
        // block.style 再 commit, 产生一条新的 PUSH, 把回滚刚清出来的 past/future
        // 又污染一遍 → redo 失效、二次 undo 卡在同一态。
        setBlockInputTextStyle(
          rolledBackEditingBlock.id,
          buildBlockInputTextStyle(rolledBackEditingBlock, {
            end: caretEnd,
            start: caretStart,
          }),
        );
      });
    },
    [
      document,
      blockRegistry,
      activeEditingBlockId,
      buildBlockInputTextStyle,
      getActiveInput,
      getBlockTextSelection,
      setBlockInputTextStyle,
      setBlockTextSelection,
      setFocusRequestKey,
      setHasChangesTrue,
      syncCollapsedTypingStyle,
      prepareMove,
      widgetRegistry,
    ],
  );

  const handleUndo = useCallback(() => {
    const restoredBlocks = history.undo(blocksRef.current);
    if (!restoredBlocks) {
      return false;
    }
    applyHistoryRollback(restoredBlocks);
    return true;
  }, [history, applyHistoryRollback]);

  const handleRedo = useCallback(() => {
    const restoredBlocks = history.redo(blocksRef.current);
    if (!restoredBlocks) {
      return false;
    }
    applyHistoryRollback(restoredBlocks);
    return true;
  }, [history, applyHistoryRollback]);

  /**
   * 用 bodyJson 替换全部内容。用于「草稿恢复」等程序性场景:
   *   - 反序列化后复用 `applyHistoryRollback`(同款 RState + native textStorage 同步逻辑)
   *   - 不入 undo 栈(草稿恢复是程序动作,undo 应回到「恢复前最后一次用户编辑」而非
   *     「恢复前的服务端值」,否则有「点 Restore 又 undo 内容变回去」的混淆)
   *   - bodyJson 解析失败时返回 false,不改动现有内容
   */
  const restoreFromBodyJson = useCallback(
    (bodyJson: string): boolean => {
      const nextBlocks = createEditorBlocksFromBodyJson(
        bodyJson,
        null,
        widgetRegistry,
      );
      if (!nextBlocks || nextBlocks.length === 0) {
        return false;
      }
      applyHistoryRollback(nextBlocks);
      return true;
    },
    [applyHistoryRollback, widgetRegistry],
  );

  /**
   * 强制 blur 当前编辑块 —— native input.blur() + Keyboard.dismiss +
   * 清 focusedId。三件套模式与 `handleInsertTextBlockDirect` 内部完全一致,
   * 这里抽出来供 Screen 在 ConfirmDrawer 弹出前显式调用。
   *
   * 关键:native input.blur() 是同步的,必定触发键盘收起;Keyboard.dismiss
   * 作为 iOS 实现路径的兜底。setFocusedId(null) 清掉 React 侧 active block 标记,
   * 保证下一帧 render 不再呈现「编辑选中态」(如蓝色 caret indicator)。
   */
  const blurActiveBlock = useCallback(() => {
    cancelMove();
    getActiveInput()?.blur();
    Keyboard.dismiss();
    blockRegistry.setFocusedId(null);
  }, [cancelMove, getActiveInput, blockRegistry]);

  // 暴露 undo/redo/canUndo/canRedo/subscribeHistory 给 Screen 层。
  // prepareSave 也合并到此处统一 export，避免重复 useImperativeHandle。
  // 暴露 prepareSave / undo / redo / canUndo / canRedo / subscribeHistory /
  // isAnyDrawerOpen / closeDrawers 给 Screen 层。三个抽屉 visible 与 setter 全部
  // 列入 deps，让 handle 在抽屉开合时重建以保证 closure 拿到最新值。
  useImperativeHandle(
    ref,
    () => ({
      scrollToAnchor: id =>
        fontHost.anchors?.scrollToAnchor(id) ?? Promise.resolve(false),
      setDefaultFontFamily: family =>
        fontHost.setDefaultFontFamily?.(family) ?? false,
      prepareSave,
      getPendingBodyJson,
      toHtml: () =>
        widgetRegistry.serializeBodyJsonToHtml(
          readBodyJson(),
          variableDefinitions,
        ),
      undo: handleUndo,
      redo: handleRedo,
      canUndo: history.canUndoNow,
      canRedo: history.canRedoNow,
      subscribeHistory: history.subscribe,
      isAnyDrawerOpen: anyDrawerOpen,
      closeDrawers: closeAllDrawers,
      blurActiveBlock,
      restoreFromBodyJson,
    }),
    [
      fontHost,
      prepareSave,
      getPendingBodyJson,
      readBodyJson,
      widgetRegistry,
      variableDefinitions,
      handleUndo,
      handleRedo,
      history,
      typographyDrawerVisible,
      colorDrawerVisible,
      linkDrawerVisible,
      setTypographyDrawerVisible,
      setColorDrawerVisible,
      setLinkDrawerVisible,
      anyDrawerOpen,
      closeAllDrawers,
      blurActiveBlock,
      restoreFromBodyJson,
    ],
  );

  const editorCommandsValue = useMemo(
    () => ({
      blocks,
      getBlocks: () => blocksRef.current,
      getBlock: document.getBlock,
      getRootBlockInstances: document.getOrder,
      runtime: saveRuntime,
      updateBlocks,
      updateBlock,
      setHasChangesTrue,
      isBlockDeletable,
      // registry.focusedId 是「正在编辑 block」的权威 source of truth：
      // TextWidget 在 onFocus 时主动 setFocusedId，
      // 不与抽屉 blur 链路耦合，下游消费者看到的信号稳定。
      focusedBlockId: blockRegistry.focusedId,
      setFocusedBlockId,
      deleteSelectedBlock: handleDeleteSelected,
      moveBlock,
      focusNonTextBlock: handleFocusNonTextCursor,
    }),
    [
      blocks,
      document,
      blockRegistry.focusedId,
      isBlockDeletable,
      updateBlocks,
      updateBlock,
      setHasChangesTrue,
      setFocusedBlockId,
      handleDeleteSelected,
      moveBlock,
      handleFocusNonTextCursor,
      saveRuntime,
    ],
  );

  /**
   * 段落级样式操作（与 Format 抽屉同源）—— 供 toolbar 折叠 caret 模式消费。
   *
   * 直接转发 useTypographyDrawerHandlers 内部生成的方法：
   * - BIUS 走 `runWholeBlockInlineToggle` → applyWholeBlockUniformStyle（写
   *   React state 的 block.style + runs + appliedInlineStyle + setValue 反推 native）
   * - Color 入口走 `handleOpenColorDrawerFromTypography`：初始色读
   *   block.style.color，submit/remove 自动通过 colorDrawerSourceRef='format'
   *   走 applyWholeBlockColor 整段涂色路径。
   *
   * 与 inline 入口（handle?.toggleBold / toolbar onEditColor selection-aware）
   * 是两条并行的语义路径；toolbar 根据是否 collapsed 在两者之间分流。
   */
  const blockStyleActionsValue = useMemo<EditorBlockStyleActions>(
    () => ({
      toggleBlockBold: handleTypographyToggleBold,
      toggleBlockItalic: handleTypographyToggleItalic,
      toggleBlockUnderline: handleTypographyToggleUnderline,
      toggleBlockStrikethrough: handleTypographyToggleStrikethrough,
      openBlockColorDrawer: handleOpenColorDrawerFromTypography,
    }),
    [
      handleOpenColorDrawerFromTypography,
      handleTypographyToggleBold,
      handleTypographyToggleItalic,
      handleTypographyToggleStrikethrough,
      handleTypographyToggleUnderline,
    ],
  );

  const setBlockView = useCallback((id: string, view: ViewInstance | null) => {
    if (view) blockViewRefs.current.set(id, view);
    else blockViewRefs.current.delete(id);
  }, []);
  const lastBlockId = blocks.at(-1)?.id;
  const blockPresentation = useMemo(
    () => ({
      selectedId: selectedBlockId,
      cursorId: focusedNonTextBlockId,
      cursorSide: focusedNonTextSide ?? undefined,
      lastId: lastBlockId,
    }),
    [selectedBlockId, focusedNonTextBlockId, focusedNonTextSide, lastBlockId],
  );
  const renderCurrentBlockRow = useMemoizedFn(
    (instance: BlockInstance<EditorBlock>, flowSlot?: FlowSlot) => {
      return (
        <RootEditorBlockRow
          instance={instance}
          flowSlot={flowSlot}
          defaultTextStyle={defaultTextStyle}
          isBlockDeletable={isBlockDeletable}
          onChangeSelection={setBlockTextSelection}
          onFocusCursor={handleFocusNonTextCursor}
          onIndent={handleIndent}
          onPaste={
            instance.getSnapshot().widgetKey === 'text'
              ? (handlePasteHtml as unknown as (
                  regionId: string,
                  event: unknown,
                ) => void)
              : undefined
          }
          onSelect={handleSelectBlock}
          // Any widget can host a text region. All region
          // blurs must share the drawer's focus-retention guard.
          onStopEditing={handleStopEditingText}
          setBlockView={setBlockView}
        />
      );
    },
  );
  const renderBlockRow = useCallback(
    (instance: BlockInstance<EditorBlock>, flowSlot?: FlowSlot) =>
      renderCurrentBlockRow(instance, flowSlot),
    [renderCurrentBlockRow, defaultTextStyle, isBlockDeletable, widgetRegistry],
  );
  const getFlowSlot = useCallback(
    (instance: BlockInstance<EditorBlock>) => adjacentStyles.get(instance.id),
    [adjacentStyles],
  );
  const canTransfer = useMemoizedFn((instance: BlockInstance<EditorBlock>) =>
    isBlockDeletable(instance.getSnapshot()),
  );

  return (
    <EditorCommandsProvider value={editorCommandsValue}>
      {(onDocumentChange || onChangeBodyJson) && (
        <EditorDocumentObserver
          document={document}
          onChange={publishDocumentChange}
        />
      )}
      <RteSelectionProvider
        focusedBlockId={selectedBlockId}
        onSelectBlock={setSelectedBlockId}
        cursorBlockId={focusedNonTextBlockId}
        onBlurInput={blurMenuInput}
        scrollRef={popoverScrollRef}
        scrollOffsetRef={popoverScrollOffsetRef}
      >
        <EditorBlockStyleActionsProvider value={blockStyleActionsValue}>
          <View style={[styles.container, styles.wysiwygContainer]}>
            <View style={styles.wysiwygEditorSurface}>
              <View
                style={[
                  styles.blockListContainer,
                  styles.wysiwygBlockListContainer,
                ]}
              >
                <View
                  ref={blockListViewRef}
                  collapsable={false}
                  onResponderRelease={handleBlocksResponderRelease}
                  onResponderTerminate={handleBlocksResponderTerminate}
                  onStartShouldSetResponder={
                    handleBlocksStartShouldSetResponder
                  }
                  style={[styles.blocks, styles.wysiwygBlocks]}
                >
                  <RteSelectionSurface>
                    <EditorBlockPresentationProvider {...blockPresentation}>
                      <BlockTransferContext.Provider value={blockTransfer}>
                        <BlockDragPreviewHost>
                          <EditorDocumentBlockList
                            data={blockInstances}
                            layout={adjacentStyles.size ? 'flow' : 'list'}
                            getFlowSlot={getFlowSlot}
                            onDrop={handleSortableBlockDrop}
                            onDragEnd={handleBlockDragEnd}
                            onDragStart={handleBlockDragStart}
                            onItemLayout={handleBlockLayout}
                            scrollRef={popoverScrollRef}
                            scrollOffsetRef={popoverScrollOffsetRef}
                            renderItem={renderBlockRow}
                            transferList={ROOT_TRANSFER_LIST}
                            canTransfer={canTransfer}
                          />
                        </BlockDragPreviewHost>
                      </BlockTransferContext.Provider>
                    </EditorBlockPresentationProvider>
                    {/* A focus-only receiver must have no native ScrollView parent:
                      keyboard avoidance would otherwise scroll to its stale or
                      offscreen owner position when focus leaves a nested input.
                      Keep this RtePortal mounted through selection and reordering. */}
                    <RtePortal>
                      <View
                        pointerEvents="none"
                        style={styles.keyboardReceiver}
                      >
                        <TextInput
                          ref={hiddenTextInputRef}
                          accessible={false}
                          submitBehavior="submit"
                          multiline={false}
                          onBlur={handleHiddenInputBlur}
                          onChangeText={handleHiddenInputText}
                          onKeyPress={handleHiddenInputKeyPress}
                          onSubmitEditing={handleHiddenInputEnter}
                          style={{
                            position: 'absolute',
                            opacity: 0,
                            width: 1,
                            height: 1,
                          }}
                          value=""
                        />
                      </View>
                    </RtePortal>
                  </RteSelectionSurface>
                </View>

                <AppPressable
                  accessibilityLabel="Focus editor"
                  accessibilityRole="button"
                  onPress={handleFocusComposerArea}
                  style={styles.trailingComposerPressArea}
                />
              </View>

              {/* 始终挂载 accessory toolbar，确保首次 focus 时已建立键盘订阅。 */}
              {TextCommands ? (
                <TextCommands ref={textCommandsRef} session={textCommandsSession}>
                  {commands =>
                    TextControls ? (
                      <TextControls
                        commands={commands}
                        toolbar={{
                          ...toolbarProps,
                          fallbackFocusedData: selectedTextBlock?.data ?? null,
                          mode: 'accessory',
                          visible:
                            !linkDrawerVisible &&
                            (isToolbarActive ||
                              isToolbarVisibleForNonTextCursor ||
                              blockRegistry.nativeSyncing ||
                              isToolbarVisibleForSelectedText),
                        }}
                        uniformBlockStyle={uniformBlockStyle}
                        enrichedStyleState={selectedEnrichedStyleState}
                        visible={typographyDrawerVisible}
                        onClose={handleCloseTypographyDrawer}
                        onEditColor={handleOpenColorDrawerFromTypography}
                        onIndent={handleIndent}
                        onSelectAlign={handleSelectAlign}
                      />
                    ) : null
                  }
                </TextCommands>
              ) : null}
            </View>

            {InsertBlockDrawer ? (
              <InsertBlockDrawer
                getRootBlockInstances={document.getOrder}
                onSelect={handleInsertBlockType}
                onClose={() => setBlockInsertDrawerVisible(false)}
                onClosed={handleBlockInsertDrawerClosed}
                visible={blockInsertDrawerVisible}
              />
            ) : null}

            {LinkDrawer ? (
              <LinkDrawer
                draft={linkDraft}
                onClose={handleCloseLinkDrawer}
                onRemove={linkDrawerIsEditing ? handleRemoveLink : undefined}
                onSubmit={handleSubmitLinkCommand}
                isEditing={linkDrawerIsEditing}
                getRootBlockInstances={document.getOrder}
                visible={linkDrawerVisible}
              />
            ) : null}

            {ColorDrawer ? (
              <ColorDrawer
                color={colorDraft}
                existingColor={colorExistingAtOpen}
                onChangeColor={setColorDraft}
                onClose={handleCloseColorDrawer}
                onRemove={
                  colorExistingAtOpen === null ? undefined : handleRemoveColor
                }
                onSubmit={handleSubmitColor}
                recentColors={recentColors}
                visible={colorDrawerVisible}
              />
            ) : null}
          </View>
        </EditorBlockStyleActionsProvider>
      </RteSelectionProvider>
    </EditorCommandsProvider>
  );
}

/**
 * RichTextEditor — 带 Provider 包装的公开入口。
 *
 * EditorBlockRegistryProvider 必须包裹消费
 * useFocusedRegion() 的子组件。不能在同一个
 * 组件 body 里既提供又消费（第一次渲染时 context 还没建立）。
 */
export function RichTextEditor(props: RichTextEditorProps) {
  const definitions = useRteDefinitions();
  const parentHost = useOptionalRteHost();
  const widgetRegistry = useMemo(() => {
    if (parentHost) {
      return resolveRichTextViewRegistry(
        definitions,
        parentHost.widgetRegistry,
      );
    }

    const registry = resolveRichTextViewRegistry(definitions);
    props.inlineNodeAdapters?.forEach(adapter =>
      registry.registerInlineNodeAdapter(adapter),
    );
    return registry;
  }, [parentHost, definitions, props.inlineNodeAdapters]);

  const editorHost = useMemo(
    () =>
      parentHost
        ? {
            ...parentHost,
            widgetRegistry,
            onLinkPress: props.onLinkPress ?? parentHost.onLinkPress,
            disableLinkNavigation:
              parentHost.disableLinkNavigation || props.disableLinkNavigation,
            defaultTextStyle:
              props.defaultTextStyle ?? parentHost.defaultTextStyle,
            defaultBackgroundColor:
              props.defaultBackgroundColor ?? parentHost.defaultBackgroundColor,
          }
        : undefined,
    [
      parentHost,
      widgetRegistry,
      props.onLinkPress,
      props.disableLinkNavigation,
      props.defaultTextStyle,
      props.defaultBackgroundColor,
    ],
  );

  const editor = (
    <EditorBlockRegistryProvider widgetRegistry={widgetRegistry}>
      <RichTextEditorInner {...props} />
    </EditorBlockRegistryProvider>
  );

  if (editorHost) {
    return (
      <RteFontScope
        host={editorHost}
        defaultFontFamily={props.defaultFontFamily}
        onDefaultFontFamilyChange={props.onDefaultFontFamilyChange}
        fontRuntime={props.fontRuntime}
      >
        {editor}
      </RteFontScope>
    );
  }

  return (
    <RichTextContainer
      defaultFontFamily={props.defaultFontFamily}
      onDefaultFontFamilyChange={props.onDefaultFontFamilyChange}
      fontRuntime={props.fontRuntime}
      defaultTextStyle={props.defaultTextStyle}
      defaultBackgroundColor={props.defaultBackgroundColor}
      onLinkPress={props.onLinkPress}
      disableLinkNavigation={props.disableLinkNavigation}
      anchorScrollRef={props.popoverScrollRef}
      anchorScrollOffsetRef={props.popoverScrollOffsetRef}
      minContentWidth={220}
      initialContentWidth={props.initialContentWidth}
      widgetRegistry={widgetRegistry}
    >
      {editor}
    </RichTextContainer>
  );
}

const styles = StyleSheet.create({
  keyboardReceiver: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
  },
  container: {
    gap: sizes.md,
  },
  wysiwygContainer: {
    flexGrow: 1,
  },
  blocks: {
    gap: 0,
  },
  wysiwygBlocks: {
    gap: 0,
  },
  wysiwygEditorSurface: {
    flexGrow: 1,
    minHeight: 0,
  },
  blockListContainer: {
    position: 'relative',
  },
  wysiwygBlockListContainer: {
    flexGrow: 1,
    minHeight: 0,
  },
  trailingComposerPressArea: {
    flexGrow: 1,
    minHeight: sizes.xl * 5,
  },
});
