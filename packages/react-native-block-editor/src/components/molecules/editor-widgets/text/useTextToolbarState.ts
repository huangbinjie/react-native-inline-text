/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text toolbar state and format availability.
 *
 * ## 文件组织
 * - toolbarStyles.ts: presentation styles.
 */
import { useMemoizedFn } from 'ahooks';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { EditorTextBlockData } from "./types";
import {
  useFocusedRegion,
  useFocusedRegionData,
} from "../../editor/core/context/EditorBlockRegistryContext";
import { useBlockStyleActions } from "../../editor/core/context/EditorBlockStyleActionsContext";
import { useEditorActions } from "../../editor/core/context/EditorCommandsContext";
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../editor/core/text/constants";
import {
  getLinkAtSelection,
  getTextStyleAtSelection,
  getToolbarInlineColorAtSelection,
  getToolbarTextStyleAtSelection,
  hasSelectedRunsFormatting,
  isWholeBlockInlineStyleActive,
  splitRunsAroundRange,
} from "../../editor/core/text/text-runs";
import type {
  EditorTextAlign,
  EditorTextStyle,
} from "../../editor/edit/types";
import {
  useRteSelectionMenu,
  useRteSelectionRemoval,
} from "../../editor/runtime";
import { isDefaultTextColor } from "../../editor/utils/colors";

import { useInlineBookmarkEdit } from '../structure/bookmark/useInlineBookmarkEdit';

export interface EditorTextToolbarProps {
  /**
   * 上下文尚无 focusedData 时的兜底数据（如 accessory 模式下的当前选中文本块）。
   * 只需 `EditorTextBlockData`——本组件仅读 `heading`/`style`/`runs`，
   * 不使用 `BlockData` 额外携带的 `defaultStyle`（context 产出的 registryFocusedData
   * 仍是完整 BlockData）。
   */
  fallbackFocusedData?: EditorTextBlockData | null;
  /**
   * drawer 可见性状态和打开回调。
   * 主入口管理抽屉可见性（用于键盘处理），toolbar 读取并渲染按钮 active 状态。
   */
  isTypographyActive?: boolean;
  isColorActive?: boolean;
  isLinkActive?: boolean;
  onEditColor?: () => void;
  onEditLink?: () => void;
  onEditTypography?: () => void;
  /** collapsed caret 上尚未写入 runs 的下一次输入颜色。 */
  typingColorOverride?: string | null;
  mode: 'inline' | 'accessory';
  /**
   * accessory 模式下控制 toolbar 内容的显隐。
   * KeyboardStickyView 始终挂载（确保首次 keyboard 打开时已订阅 animated value），
   * 仅通过 visible 切换内容渲染。
   */
  visible?: boolean;
  /** 编辑器级操作：插入新块（由 EditorCommandsContext 提供） */
  onInsertBlock?: () => void;
  /** 编辑器级操作：插入媒体（由 EditorCommandsContext 提供） */
  onInsertMedia?: () => void;
  /** 相册选择仍在进行时，避免重复打开原生 picker。 */
  isMediaPicking?: boolean;
  /** Document-level reordering; omitted while a nested input is focused. */
  onMoveBlock?: (delta: -1 | 1) => void;
  canMoveBlockUp?: boolean;
  canMoveBlockDown?: boolean;
}
export function useTextToolbarState({
  isTypographyActive = false,
  isColorActive: _isColorActiveProp = false,
  isLinkActive: isLinkActiveProp = false,
  mode,
  visible = true,
  onEditColor,
  onEditLink,
  onEditTypography,
  onInsertBlock,
  onInsertMedia,
  isMediaPicking = false,
  typingColorOverride = null,
  fallbackFocusedData = null,
  onMoveBlock,
  canMoveBlockUp = false,
  canMoveBlockDown = false,
}: EditorTextToolbarProps) {
  const { t } = useTranslation();
  const onEditBlock = useRteSelectionMenu();
  const selectionRemoval = useRteSelectionRemoval();

  // ---------------------------------------------------------------------------
  // 从 context 读取 block handle 和当前聚焦的 input 数据，
  // 内部计算 toolbar 所需的所有显示状态。
  // ---------------------------------------------------------------------------
  const handle = useFocusedRegion();

  const blockStyleActions = useBlockStyleActions();

  const { deleteSelectedBlock: deleteEditorBlock } = useEditorActions();
  const deleteSelectedBlock = useMemoizedFn(() => {
    if (selectionRemoval) {
      selectionRemoval.remove();
      return;
    }
    if (handle) {
      handle.commands.deleteBlock(handle.id);
      return;
    }
    deleteEditorBlock();
  });

  const {
    focusedData: registryFocusedData,
    focusedSelection,
    focusedEnrichedState,
  } = useFocusedRegionData();

  const focusedData = (registryFocusedData ??
    fallbackFocusedData) as EditorTextBlockData | null;
  const onEditBookmark = useInlineBookmarkEdit(
    handle,
    registryFocusedData?.runs,
    focusedSelection,
  );

  const isTextBlock = handle?.type === 'text';

  // -- formattingDisabled：非文本块时整体禁用所有文本格式按钮 --
  // 从 block capabilities 读取，不再需要单独的 props。
  const formattingDisabled =
    Boolean(onEditBlock) ||
    (isTextBlock
      ? !handle.capabilities.formatting
      : !handle?.capabilities.formatting);

  /**
   * 段落级 BIUS 禁用判断。
   *
   * 历史（v6）：toolbar BIUS 走 inline XOR 路径（`handle?.toggleBold?.()`），在
   * 已被 Format 抽屉整段 toggle 过（`appliedInlineStyle[key] === true`）的段上再按
   * 会触发 native format bitmask 误 OR（`1|2|4|8=15`），所以 v6 把这四项都禁了
   * 引导用户去 Format 抽屉取消。
   *
   * 现在（toolbar collapsed 已改段落级）：collapsed 模式下 toolbar BIUS 走
   * `blockStyleActions.toggleBlockBold/...`（同一 `applyWholeBlockUniformStyle` 路径,
   * force-push 而非 XOR），跟 Format 抽屉一致 —— 段落级 toggle 的脏写风险已消除,
   * 用户可以直接在 toolbar 上 toggle off 整段段落级 BIUS。
   * 故 v6 的 `appliedInlineStyle[key] === true` 禁用规则全部移除。
   *
   * **唯一保留**：heading 段禁 B。`<h1>` 等段落级 bold 是 paragraph trait
   * （由 heading level 决定），用户点 B 会叠加 inline bold attribute →
   * 与 paragraph-bold 同时存在触发 iOS UIFont fallback + native onChangeHtml
   * format bitmask 脏写（v6 时序验证过的回归 bug）。heading→B 规则留作 native
   * bug 兜底，与 tile 视觉 fallback active（`uniformBlockStyle.bold`）配合："看起来
   * 亮、点了不响应"，引导用户去 Format 抽屉切 Body/Title。
   *
   * I / U / S 在 heading 段和普通段都可用 —— 它们不是 paragraph trait，叠加不会
   * 触发上述 native 路径。
   */
  const disabledInlineFormats = useMemo(
    () => ({
      bold: focusedData?.heading != null,
      italic: false,
      strikethrough: false,
      underline: false,
    }),
    [focusedData?.heading],
  );

  // -- selectedStyle：toolbar 激活样式 --
  // focusedSelection 在 mount 时可能为 null（native 尚未触发选区事件），
  // 用 focusedData.style 作为 fallback，让 toolbar 立即渲染格式按钮。
  // native 选区到了之后 focusedSelection 非 null，走正常选区逻辑。
  //
  // BIUS 始终优先使用 enriched state（native 端实时报告的格式状态），
  // 因为 toolbar 按钮点击触发 SUPPRESSED onChangeHtml → parseAndReport
  // 不跑 → parsedData 的 runs 过期 → caretStyle/rangeStyle 的 BIUS 不准。
  // enriched state 由 onChangeState 同步更新，永远是最新值。
  const selectedStyle: EditorTextStyle | null = (() => {
    if (!focusedData) return null;

    // enriched 对齐（null selection 和 range selection 共用）
    const resolveAlign = () => {
      if (focusedEnrichedState) {
        const ea: string = focusedEnrichedState.alignment ?? '';
        if (ea === 'left' || ea === 'center' || ea === 'right') {
          return ea as EditorTextAlign;
        }
      }
      return focusedData.style.align;
    };

    // null selection（mount 时 native 尚未触发选区事件）：
    // 优先用 enriched state；无 enriched 时从 runs 推导 BIUS（而非用 block
    // style，因为 block style 不含 run 级别的 italic/bold 等格式）。
    if (!focusedSelection) {
      if (focusedEnrichedState) {
        return {
          ...focusedData.style,
          align: resolveAlign(),
          bold: focusedEnrichedState.bold?.isActive ?? focusedData.style.bold,
          italic:
            focusedEnrichedState.italic?.isActive ?? focusedData.style.italic,
          strikethrough:
            focusedEnrichedState.strikeThrough?.isActive ??
            focusedData.style.strikethrough,
          subscript:
            focusedEnrichedState.subscript?.isActive ??
            focusedData.style.subscript,
          superscript:
            focusedEnrichedState.superscript?.isActive ??
            focusedData.style.superscript,
          underline:
            focusedEnrichedState.underline?.isActive ??
            focusedData.style.underline,
        };
      }
      // 无 enriched state：取第一个 run 的 BIUS 作为初始值。
      // 表格 cell focus 时 runs 已解析完成，第一个 run 通常就是整个文本的格式。
      const firstRun = focusedData.runs?.[0]?.style;
      return {
        ...focusedData.style,
        align: resolveAlign(),
        bold: firstRun?.bold ?? focusedData.style.bold,
        italic: firstRun?.italic ?? focusedData.style.italic,
        strikethrough:
          firstRun?.strikethrough ?? focusedData.style.strikethrough,
        underline: firstRun?.underline ?? focusedData.style.underline,
      };
    }

    // 有 runs 查询（collapsed 或 range）
    const runsStyle = getToolbarTextStyleAtSelection(
      focusedData.runs,
      focusedSelection,
      focusedData.style,
    );

    if (focusedEnrichedState) {
      // 有 enriched state：用它覆盖 BIUS（不管是 collapsed 还是 range）。
      // collapsed：光标处格式 → enriched 实时值最准确。
      // range：runs 可能因 SUPPRESSED onChangeHtml 过期，enriched 是最新值。
      return {
        ...runsStyle,
        align: resolveAlign(),
        bold: focusedEnrichedState.bold?.isActive ?? runsStyle.bold,
        italic: focusedEnrichedState.italic?.isActive ?? runsStyle.italic,
        strikethrough:
          focusedEnrichedState.strikeThrough?.isActive ??
          runsStyle.strikethrough,
        subscript:
          focusedEnrichedState.subscript?.isActive ?? runsStyle.subscript,
        superscript:
          focusedEnrichedState.superscript?.isActive ?? runsStyle.superscript,
        underline:
          focusedEnrichedState.underline?.isActive ?? runsStyle.underline,
      };
    }

    // 无 enriched state：纯 runs 查询 + block 对齐
    return { ...runsStyle, align: focusedData.style.align };
  })();

  // -- selectedInlineColor / isColorActive --
  const { selectedInlineColor, isColorActive } = (() => {
    if (!focusedData || !focusedSelection) {
      return { selectedInlineColor: undefined, isColorActive: false };
    }
    const isCollapsed = focusedSelection.start === focusedSelection.end;
    const rawColor =
      isCollapsed && typingColorOverride != null
        ? typingColorOverride
        : getToolbarInlineColorAtSelection(
            focusedData.runs,
            focusedSelection,
            focusedData.style,
          );
    const effectiveColor =
      rawColor && !isDefaultTextColor(rawColor) ? rawColor : undefined;
    return {
      selectedInlineColor: effectiveColor,
      // color button active: 有色且非 collapsed
      isColorActive: Boolean(effectiveColor) && !isCollapsed,
    };
  })();

  // -- isLinkActive --
  const isLinkActive = (() => {
    if (!focusedData || !focusedSelection) return isLinkActiveProp;
    const link = getLinkAtSelection(focusedData.runs, focusedSelection);
    return Boolean(link);
  })();

  // -- hasClearableFormatting --
  const isCollapsed =
    !focusedSelection || focusedSelection.start === focusedSelection.end;

  const hasBlockStyleFormatting = Boolean(
    isCollapsed &&
    focusedData &&
    focusedData.runs.length === 0 &&
    (focusedData.style.bold ||
      focusedData.style.italic ||
      focusedData.style.underline ||
      focusedData.style.strikethrough ||
      (focusedData.style.color != null &&
        !isDefaultTextColor(focusedData.style.color)) ||
      Object.values(focusedData.appliedInlineStyle ?? {}).some(Boolean)),
  );

  // collapsed 把整行字符样式及 heading 重置为默认 Body；range 只清选区，
  // 字号 / 字体仍回落到当前 block baseline。
  const hasClearableFormatting = (() => {
    if (!focusedData) return false;
    if (isCollapsed) {
      const hasTypography = (style: EditorTextStyle) =>
        (style.fontSize != null &&
          style.fontSize !== DEFAULT_EDITOR_TEXT_STYLE.fontSize) ||
        style.fontFamily !== DEFAULT_EDITOR_TEXT_STYLE.fontFamily ||
        (style.lineHeight != null &&
          style.lineHeight !== DEFAULT_EDITOR_TEXT_STYLE.lineHeight) ||
        // JSON 读回会按字号推导 size=sm；显式字号相同就不是额外格式。
        (style.fontSize == null &&
          style.size !== DEFAULT_EDITOR_TEXT_STYLE.size);
      return (
        focusedData.heading != null ||
        hasTypography(focusedData.style) ||
        hasBlockStyleFormatting ||
        focusedData.runs.some(
          run =>
            run.style.bold ||
            run.style.italic ||
            run.style.underline ||
            run.style.strikethrough ||
            run.style.subscript ||
            run.style.superscript ||
            (run.style.color != null && !isDefaultTextColor(run.style.color)) ||
            hasTypography(run.style) ||
            run.link != null,
        )
      );
    }
    if (!focusedSelection) return false;
    const { selected } = splitRunsAroundRange(
      focusedData.runs,
      focusedSelection,
    );
    return (
      hasSelectedRunsFormatting(
        focusedData.runs.map(run =>
          isDefaultTextColor(run.style.color)
            ? {
                ...run,
                style: { ...run.style, color: focusedData.style.color },
              }
            : run,
        ),
        focusedSelection,
        {
          ...focusedData.style,
          bold: false,
          italic: false,
          underline: false,
          strikethrough: false,
          subscript: false,
          superscript: false,
        },
      ) ||
      selected.some(
        run =>
          (run.style.lineHeight != null &&
            run.style.lineHeight !== focusedData.style.lineHeight) ||
          (run.style.size != null && run.style.size !== focusedData.style.size),
      )
    );
  })();

  /**
   * uniformBlockStyle —— 整块 uniform 状态：所有 runs 都带这个 style。
   * 与 Format 抽屉的 `uniformBlockStyle` 完全同源：
   * `getToolbarTextStyleAtSelection(runs, {0, totalLen}, block.style)`。
   *
   * 用于整段样式判定及标题 B 的高亮兜底。
   */
  const uniformBlockStyle: EditorTextStyle = focusedData
    ? {
        ...getToolbarTextStyleAtSelection(
          focusedData.runs,
          { end: focusedData.text.length, start: 0 },
          focusedData.style,
        ),
        align: focusedData.style.align,
      }
    : DEFAULT_EDITOR_TEXT_STYLE;

  /**
   * 整段 B/I/U/S 状态，与 Format 抽屉的整段样式同源。
   *
   * 设计语义（与 Format 抽屉 `appliedInlineStyle` 同源）：
   * - 显式触发过整段 BIUS 时读 appliedInlineStyle；否则读整块 runs 的实际样式。
   * - heading 段例外：fallback 到 `uniformBlockStyle.bold` —— heading 段在
   *   视觉上确实是粗（ NSMutableParagraphStyle 全段 bold trait）。
   *
   * range selection 时仍走 selectedStyle（runs 交集，inline 语义）。
   */
  const blockLevelActive = useMemo(() => {
    const isHeadingBlock = focusedData?.heading != null;
    const active = (key: 'bold' | 'italic' | 'strikethrough' | 'underline') =>
      focusedData
        ? isWholeBlockInlineStyleActive(
            focusedData.runs,
            focusedData.text.length,
            focusedData.style,
            focusedData.appliedInlineStyle,
            key,
          )
        : false;
    return {
      bold: active('bold') || (isHeadingBlock && uniformBlockStyle.bold),
      italic: active('italic'),
      strikethrough: active('strikethrough'),
      underline: active('underline'),
    };
  }, [focusedData, uniformBlockStyle.bold]);

  const caret = focusedSelection?.start ?? 0;
  const typingBold = (() => {
    if (focusedData?.heading != null) return blockLevelActive.bold;
    const nativeBold = focusedEnrichedState?.bold?.isActive;
    if (nativeBold !== undefined) return nativeBold;
    if (!focusedData) return false;
    if (caret > 0 && focusedData.text[caret - 1] !== '\n')
      return getTextStyleAtSelection(
        focusedData.runs,
        { start: caret - 1, end: caret },
        focusedData.style,
      ).bold;
    // At the start of a token-only row, the label's weight isn't inherited.
    return focusedData.runs[0]?.protectedToken
      ? focusedData.style.bold
      : blockLevelActive.bold;
  })();

  /**
   * Collapsed B shows the typing weight. Its action still formats the block.
   */
  const effectiveBiusActive = isCollapsed
    ? {
        ...blockLevelActive,
        bold: typingBold,
      }
    : {
        bold: selectedStyle?.bold ?? false,
        italic: selectedStyle?.italic ?? false,
        strikethrough: selectedStyle?.strikethrough ?? false,
        underline: selectedStyle?.underline ?? false,
      };

  const effectiveScriptActive = {
    // Native can briefly report both mutually exclusive script markers while
    // the collapsed caret state catches up after a toggle. Keep the toolbar
    // deterministic and let superscript win that transient overlap.
    superscript: selectedStyle?.superscript === true,
    subscript:
      selectedStyle?.superscript !== true && selectedStyle?.subscript === true,
  };

  /**
   * collapsed-caret 模式下 Color tile 的初始色与 active 状态。
   * 与 Format 抽屉同源：读 `block.style.color`（段落 baseline），
   * 而非 caret 处 inline 色 —— toolbar 在 collapsed 时反映「整段当前色」。
   *
   * range selection 时仍走 selectedInlineColor（runs 实际色 + override）。
   */
  const blockLevelColor = isCollapsed ? focusedData?.style.color : undefined;

  const blockLevelColorActive = Boolean(
    isCollapsed && blockLevelColor && !isDefaultTextColor(blockLevelColor),
  );

  /**
   * Color tile effective 显示色 / active 状态：
   * - collapsed：用整段 baseline (block.style.color)
   * - range：用 inline selection 色
   */
  const effectiveColor = isCollapsed ? blockLevelColor : selectedInlineColor;

  const effectiveColorActive = isCollapsed
    ? blockLevelColorActive
    : isColorActive;

  const canRenderFormatting = Boolean(selectedStyle);

  const hasFormatAction = Boolean(onEditTypography);

  return {
    canRenderFormatting,
    t,
    handle,
    blockStyleActions,
    deleteSelectedBlock,
    deletionDisabled: selectionRemoval?.canRemove === false,
    formattingDisabled,
    disabledInlineFormats,
    selectedStyle,
    isLinkActive,
    isCollapsed,
    hasClearableFormatting,
    effectiveBiusActive,
    effectiveScriptActive,
    effectiveColor,
    effectiveColorActive,
    hasFormatAction,
    isTypographyActive,
    mode,
    visible,
    onEditBlock,
    onEditBookmark,
    onEditColor,
    onEditLink,
    onEditTypography,
    onInsertBlock,
    onInsertMedia,
    isMediaPicking,
    onMoveBlock,
    canMoveBlockUp,
    canMoveBlockDown,
  };
}
