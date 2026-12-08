/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text tools own heading, quote and list controls and commands.
 */
import React, { useImperativeHandle } from "react";

import { useFocusedRegionData } from "../../editor/core/context/EditorBlockRegistryContext";
import { useEditorCommands } from "../../editor/core/context/EditorCommandsContext";
import type { TextControlsProps } from "../../editor/core/text/textControls";
import type { TextToolbarExtensions } from "./toolbarExtensions";
import { EditorTextToolbar } from "./EditorTextToolbar";
import { EditorTypographyDrawer } from "./EditorTypographyDrawer";
import type { EditorTextBlockData } from "./types";
import { useTypographyDrawerHandlers } from "./useTypographyDrawerHandlers";

export function TextEditingControls({
  ref,
  session,
  toolbar,
  uniformBlockStyle,
  enrichedStyleState,
  visible,
  onClose,
  onEditColor,
  onIndent,
  onSelectAlign,
  toolbarActions,
  ToolbarBackground,
}: TextControlsProps & TextToolbarExtensions) {
  const { focusedData: regionData } = useFocusedRegionData();
  const focusedData = regionData as EditorTextBlockData | null;
  const selectedTextBlock = toolbar.fallbackFocusedData
    ? { data: toolbar.fallbackFocusedData as EditorTextBlockData }
    : null;
  const formatData = selectedTextBlock?.data ?? focusedData;
  const firstFont =
    formatData?.runs[0]?.style.fontFamily ?? formatData?.style.fontFamily;
  const fontFamily = formatData?.runs.every(
    (run) => run.style.fontFamily === firstFont
  )
    ? firstFont ?? null
    : null;
  const { blocks, getBlocks, updateBlocks, setHasChangesTrue } =
    useEditorCommands();
  const commands = useTypographyDrawerHandlers({
    ...session,
    blocks,
    getBlocks,
    updateBlocks,
    setHasChangesTrue,
  });
  const {
    handleSelectTypographyPreset,
    handleSelectTypographyFontSize,
    handleSelectTypographyFontFamily,
    handleTypographyToggleBold,
    handleTypographyToggleItalic,
    handleTypographyToggleStrikethrough,
    handleTypographyToggleUnderline,
    handleToggleTypographyBulletList,
    handleToggleTypographyNumberList,
    handleToggleTypographyQuote,
  } = commands;
  useImperativeHandle(ref, () => ({
    toggleBold: handleTypographyToggleBold,
    toggleItalic: handleTypographyToggleItalic,
    toggleUnderline: handleTypographyToggleUnderline,
    toggleStrikethrough: handleTypographyToggleStrikethrough,
    applyWholeBlockColor: commands.applyWholeBlockColor,
    applyColorSelectionAware: commands.applyColorSelectionAware,
    submitLink: commands.handleSubmitLink,
  }));
  return (
    <>
      <EditorTextToolbar
        {...toolbar}
        toolbarActions={toolbarActions}
        ToolbarBackground={ToolbarBackground}
      />
      <EditorTypographyDrawer
        ToolbarBackground={ToolbarBackground}
        // Heading 高亮以 React state 的 block.heading 为 source of truth。
        // native enrichedStyleState.h1.isActive 在 applyWholeBlockColor 调
        // ref.setValue(html) 会被清空（textStorage 重置 typingAttributes），
        // 导致 Title/Heading/Subheading chip 误回 Body。详见 drawer 内
        // resolveActivePreset 与 activeHeading prop 注释。
        // EditorBlockRegistry 统一后直接读 focusedData（registry）。
        activeHeading={focusedData?.heading ?? null}
        // List tile 高亮以 React state 为 source of truth（native 永不参与 list
        // paragraphStyle，enrichedStyleState.orderedList/unorderedList 不可靠）。
        activeListType={focusedData?.listType ?? null}
        // Quote tile 高亮以 React state 为 source of truth。
        activeQuote={focusedData?.blockQuote === true}
        // B/I/U/S tile 高亮严格用"抽屉触发"判据 (block.appliedInlineStyle),
        // 与 toolbar 解耦：toolbar 改内容 (inline) 抽屉不该亮；只亮"抽屉触发"的部分。
        // heading 段 B 例外：视觉确实粗，由 uniformBlockStyle.bold 兜底 active,
        // 但抽屉 B 按钮仍 disabled（用户去 preset chip 切 Body 才能取消 heading）。
        //
        // 数据源优先 selectedTextBlock（blocks state，非 table cell
        // 路径由 updateBlocks 实时更新），fallback focusedData（registry）。
        // Table cell 路径 persistTableCellData 会调 pushData 同步
        // registry 的 focusedData，确保两条路径 appliedInlineStyle 都是最新的。
        appliedInlineStyle={
          (selectedTextBlock?.data.appliedInlineStyle ??
            focusedData?.appliedInlineStyle) as
            | {
                bold: boolean;
                italic: boolean;
                strikethrough: boolean;
                underline: boolean;
              }
            | undefined
        }
        enrichedStyleState={enrichedStyleState}
        fontFamily={fontFamily}
        // Format 抽屉定位为 block-level·整块 uniform：传入的是
        // getToolbarTextStyleAtSelection(runs, {0, totalLen}, block.style) 算出的
        // 「整块所有 runs 一致 style」。仅当整块所有 runs 都带 bold 才会点亮 B 等。
        // **不能**直接传 selectedStyle (=block.style) —— handleChangeBlockTextHtml 会把
        // block.style 写成 caret 所在 run 的 typing style，导致 caret 在 bb (bold) 后
        // 时抽屉错误点亮 B。
        // 复用组件顶部已计算的 uniformBlockStyle（与 toolbar active/disabled 三处同源）。
        uniformBlockStyle={uniformBlockStyle}
        selectedStyle={focusedData?.style ?? null}
        onClose={onClose}
        onEditColor={onEditColor}
        onIndent={() => onIndent(1)}
        onOutdent={() => onIndent(-1)}
        onSelectFontFamily={handleSelectTypographyFontFamily}
        onSelectFontSize={handleSelectTypographyFontSize}
        onSelectPreset={handleSelectTypographyPreset}
        // 段落级对齐：复用主组件 onSelectAlign（编辑中调 native setTextAlignment
        // + 段落 style.align；非编辑直接写 block.style.align）。drawer 内三个 align
        // tile 高亮读 uniformBlockStyle.align（整块段落属性）。
        onSelectAlign={onSelectAlign}
        onToggleBold={handleTypographyToggleBold}
        onToggleBulletList={handleToggleTypographyBulletList}
        onToggleItalic={handleTypographyToggleItalic}
        onToggleNumberList={handleToggleTypographyNumberList}
        onToggleQuote={handleToggleTypographyQuote}
        onToggleStrikethrough={handleTypographyToggleStrikethrough}
        onToggleUnderline={handleTypographyToggleUnderline}
        visible={visible}
      />
    </>
  );
}
