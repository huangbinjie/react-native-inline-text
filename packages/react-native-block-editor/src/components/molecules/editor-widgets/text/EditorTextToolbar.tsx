/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node toolbar over generic editor commands.
 */
/**
 * EditorTextToolbar — 编辑器通用工具栏。
 *
 * 不是文本专属：在 inline 与 accessory 两种模式下，承载文本格式（粗体/斜体/
 * 下划线/删除线/对齐/缩进/链接/颜色/排版）、插入 block、插入媒体等所有编辑器
 * 顶层快速操作。因此放在 editor-widgets/text/ 下。
 */
import React from 'react';
import { ScrollView, StyleSheet, View, processColor } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';

import ArrowDownLineSvg from "../../../../assets/svgs/icons/arrow/arrow_down_line.svg";
import ArrowUpLineSvg from "../../../../assets/svgs/icons/arrow/arrow_up_line.svg";
import AlignCenterLineSvg from "../../../../assets/svgs/icons/editor/align_center_line.svg";
import AlignLeftLineSvg from "../../../../assets/svgs/icons/editor/align_left_line.svg";
import AlignRightLineSvg from "../../../../assets/svgs/icons/editor/align_right_line.svg";
import BoldLineSvg from "../../../../assets/svgs/icons/editor/bold_line.svg";
import EraserLineSvg from "../../../../assets/svgs/icons/editor/eraser_line.svg";
import IndentDecreaseLineSvg from "../../../../assets/svgs/icons/editor/indent_decrease_line.svg";
import IndentIncreaseLineSvg from "../../../../assets/svgs/icons/editor/indent_increase_line.svg";
import ItalicLineSvg from "../../../../assets/svgs/icons/editor/italic_line.svg";
import PencilLineSvg from "../../../../assets/svgs/icons/editor/pencil_line.svg";
import StrikethroughLineSvg from "../../../../assets/svgs/icons/editor/strikethrough_line.svg";
import SubscriptLineSvg from "../../../../assets/svgs/icons/editor/subscript_line.svg";
import SuperscriptLineSvg from "../../../../assets/svgs/icons/editor/superscript_line.svg";
import UnderlineLineSvg from "../../../../assets/svgs/icons/editor/underline_line.svg";
import Pic2LineSvg from "../../../../assets/svgs/icons/file/pic_2_line.svg";
import AddLineSvg from "../../../../assets/svgs/icons/system/add_line.svg";
import Delete2LineSvg from "../../../../assets/svgs/icons/system/delete_2_line.svg";
import { RtePortal } from "../../editor/RtePortal";
import { useOptionalRteHost } from "../../editor/core/context/RteHostContext";
import { EDITOR_TOOLBAR_VISIBLE_HEIGHT } from "../../editor/edit/constants";
import {
  type GlassAppearanceChangeEvent,
  NativeBlurView,
} from "../../../../utils/bridges/blurView";

import {
  ColorIconButton,
  ToolbarDarkContext,
  ToolbarDivider,
  ToolbarIconButton,
  ToolbarPillButton,
} from './toolbarButtons';
import { styles } from './toolbarStyles';
import {
  type EditorTextToolbarProps,
  useTextToolbarState,
} from './useTextToolbarState';

export type { EditorTextToolbarProps } from './useTextToolbarState';

const IOS_TOOLBAR_OVERLAP = 12;
const IOS_TOOLBAR_TOTAL_HEIGHT =
  EDITOR_TOOLBAR_VISIBLE_HEIGHT + IOS_TOOLBAR_OVERLAP;

// 与其他 ToolbarIconButton 的 `<AppIcon size="lg" />`（=24pt，见 AppIcon ICON_SIZES）保持一致。

const ALIGN_OPTIONS = [
  { align: 'left', Icon: AlignLeftLineSvg },
  { align: 'center', Icon: AlignCenterLineSvg },
  { align: 'right', Icon: AlignRightLineSvg },
] as const;

export function EditorTextToolbar(props: EditorTextToolbarProps) {
  const [glassIsDark, setGlassIsDark] = React.useState<boolean | null>(null);
  const handleGlassAppearanceChange = React.useCallback(
    ({ nativeEvent }: GlassAppearanceChangeEvent) =>
      setGlassIsDark(nativeEvent.isDark),
    [],
  );
  const canvasColor = processColor(
    useOptionalRteHost()?.defaultBackgroundColor,
  );
  const darkCanvas = (() => {
    if (typeof canvasColor !== 'number') return false;
    const red = (canvasColor >>> 16) & 255;
    const green = (canvasColor >>> 8) & 255;
    const blue = canvasColor & 255;
    const opacity = (canvasColor >>> 24) / 255;
    const brightness = red * 0.299 + green * 0.587 + blue * 0.114;
    return brightness * opacity + 255 * (1 - opacity) < 128;
  })();
  const {
    canRenderFormatting,
    t,
    handle,
    blockStyleActions,
    deleteSelectedBlock,
    deletionDisabled,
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
  } = useTextToolbarState(props);
  const usesTextFormatting =
    !onEditBlock &&
    canRenderFormatting &&
    !formattingDisabled &&
    Boolean(onEditTypography);
  const primaryActionLabel = onEditBlock ? 'Menu' : 'Format';

  if (
    !canRenderFormatting &&
    !onInsertBlock &&
    !onInsertMedia &&
    !onMoveBlock &&
    !onEditBlock &&
    !onEditBookmark
  )
    return null;
  const toolbarContent = (
    <View style={styles.shellShadow}>
      <View
        style={mode === 'accessory' ? styles.accessoryRail : styles.inlineShell}
      >
        {/* Liquid Glass on iOS 26, with a matching blur on older versions. */}
        <NativeBlurView
          variant="glass"
          blurStyle={darkCanvas ? 'dark' : 'light'}
          onGlassAppearanceChange={handleGlassAppearanceChange}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
          directionalLockEnabled
          contentContainerStyle={styles.content}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          style={styles.contentScroller}
        >
          <View style={styles.group}>
            {onInsertBlock ? (
              <ToolbarIconButton
                accessibilityLabel="Insert block"
                disabled={handle?.capabilities.insertBlock === false}
                Icon={AddLineSvg}
                mode={mode}
                onPress={onInsertBlock}
                withCircle
              />
            ) : null}

            {onInsertBlock && (hasFormatAction || onInsertMedia) ? (
              <ToolbarDivider />
            ) : null}

            {onEditTypography || onEditBlock ? (
              <ToolbarPillButton
                accessibilityLabel={primaryActionLabel}
                active={usesTextFormatting && isTypographyActive}
                disabled={
                  usesTextFormatting ? formattingDisabled : !onEditBlock
                }
                label={primaryActionLabel}
                mode={mode}
                onPress={() => {
                  if (usesTextFormatting) onEditTypography?.();
                  else onEditBlock?.();
                }}
                prominent
              />
            ) : null}

            {onEditBookmark ? (
              <ToolbarIconButton
                accessibilityLabel="Edit bookmark"
                Icon={PencilLineSvg}
                mode={mode}
                onPress={onEditBookmark}
              />
            ) : null}

            {onEditTypography && onInsertMedia ? <ToolbarDivider /> : null}

            {onInsertMedia ? (
              <ToolbarIconButton
                accessibilityLabel="Insert media"
                disabled={
                  isMediaPicking || handle?.capabilities.insertBlock === false
                }
                Icon={Pic2LineSvg}
                mode={mode}
                onPress={onInsertMedia}
              />
            ) : null}

            <>
              <ToolbarIconButton
                accessibilityLabel="Bold"
                active={effectiveBiusActive.bold}
                disabled={disabledInlineFormats.bold || formattingDisabled}
                Icon={BoldLineSvg}
                mode={mode}
                onPress={() =>
                  isCollapsed
                    ? blockStyleActions?.toggleBlockBold()
                    : handle?.toggleBold?.()
                }
              />
              <ToolbarIconButton
                accessibilityLabel="Italic"
                active={effectiveBiusActive.italic}
                disabled={disabledInlineFormats.italic || formattingDisabled}
                Icon={ItalicLineSvg}
                mode={mode}
                onPress={() =>
                  isCollapsed
                    ? blockStyleActions?.toggleBlockItalic()
                    : handle?.toggleItalic?.()
                }
              />
              <ToolbarIconButton
                accessibilityLabel="Underline"
                active={effectiveBiusActive.underline}
                disabled={disabledInlineFormats.underline || formattingDisabled}
                Icon={UnderlineLineSvg}
                mode={mode}
                onPress={() =>
                  isCollapsed
                    ? blockStyleActions?.toggleBlockUnderline()
                    : handle?.toggleUnderline?.()
                }
              />
              <ToolbarIconButton
                accessibilityLabel="Strikethrough"
                active={effectiveBiusActive.strikethrough}
                disabled={
                  disabledInlineFormats.strikethrough || formattingDisabled
                }
                Icon={StrikethroughLineSvg}
                mode={mode}
                onPress={() =>
                  isCollapsed
                    ? blockStyleActions?.toggleBlockStrikethrough()
                    : handle?.toggleStrikethrough?.()
                }
              />
              <ToolbarIconButton
                accessibilityLabel="Subscript"
                active={effectiveScriptActive.subscript}
                disabled={formattingDisabled}
                Icon={SubscriptLineSvg}
                mode={mode}
                onPress={() => handle?.toggleSubscript?.()}
              />
              <ToolbarIconButton
                accessibilityLabel="Superscript"
                active={effectiveScriptActive.superscript}
                disabled={formattingDisabled}
                Icon={SuperscriptLineSvg}
                mode={mode}
                onPress={() => handle?.toggleSuperscript?.()}
              />

              <ToolbarDivider />
              <ToolbarIconButton
                accessibilityLabel="Clear formatting"
                disabled={!hasClearableFormatting || formattingDisabled}
                Icon={EraserLineSvg}
                mode={mode}
                onPress={() => handle?.clearFormatting?.()}
              />
              <ToolbarIconButton
                accessibilityLabel="Delete block"
                disabled={deletionDisabled}
                Icon={Delete2LineSvg}
                mode={mode}
                onPress={deleteSelectedBlock}
              />

              {handle?.indent ? <ToolbarDivider /> : null}

              {handle?.indent ? (
                <ToolbarIconButton
                  accessibilityLabel="Decrease indent"
                  disabled={formattingDisabled}
                  Icon={IndentDecreaseLineSvg}
                  mode={mode}
                  onPress={() => handle.indent?.(-1)}
                />
              ) : null}

              {handle?.indent ? (
                <ToolbarIconButton
                  accessibilityLabel="Increase indent"
                  disabled={formattingDisabled}
                  Icon={IndentIncreaseLineSvg}
                  mode={mode}
                  onPress={() => handle.indent?.(1)}
                />
              ) : null}

              <ToolbarDivider />

              {ALIGN_OPTIONS.map(({ align, Icon }) => (
                <ToolbarIconButton
                  key={align}
                  accessibilityLabel={`Align ${align}`}
                  active={selectedStyle?.align === align}
                  disabled={formattingDisabled}
                  Icon={Icon}
                  mode={mode}
                  onPress={() => handle?.setTextAlignment?.(align)}
                />
              ))}

              {onMoveBlock ? (
                <>
                  <ToolbarDivider />
                  <ToolbarIconButton
                    accessibilityLabel={t('MoveBlockUp')}
                    disabled={!canMoveBlockUp}
                    Icon={ArrowUpLineSvg}
                    mode={mode}
                    onPress={() => onMoveBlock(-1)}
                  />
                  <ToolbarIconButton
                    accessibilityLabel={t('MoveBlockDown')}
                    disabled={!canMoveBlockDown}
                    Icon={ArrowDownLineSvg}
                    mode={mode}
                    onPress={() => onMoveBlock(1)}
                  />
                </>
              ) : null}

              {onEditLink || onEditColor ? <ToolbarDivider /> : null}

              {onEditLink ? (
                <ToolbarPillButton
                  accessibilityLabel={'Link'}
                  active={isLinkActive}
                  disabled={formattingDisabled}
                  label={'Link'}
                  mode={mode}
                  onPress={onEditLink}
                />
              ) : null}

              {onEditColor ? (
                <ColorIconButton
                  accessibilityLabel={'Color'}
                  active={effectiveColorActive}
                  color={effectiveColor}
                  disabled={formattingDisabled}
                  mode={mode}
                  onPress={
                    isCollapsed
                      ? () => blockStyleActions?.openBlockColorDrawer()
                      : onEditColor
                  }
                />
              ) : null}
            </>
          </View>
        </ScrollView>
      </View>
    </View>
  );
  const themedToolbar = (
    <ToolbarDarkContext.Provider value={glassIsDark ?? darkCanvas}>
      {toolbarContent}
    </ToolbarDarkContext.Provider>
  );

  if (mode === 'accessory') {
    return (
      <RtePortal>
        <KeyboardStickyView
          offset={{
            closed: IOS_TOOLBAR_TOTAL_HEIGHT,
            opened: IOS_TOOLBAR_OVERLAP,
          }}
          style={styles.accessoryStickyContainer}
        >
          {visible ? (
            <View style={styles.accessoryShell}>{themedToolbar}</View>
          ) : null}
        </KeyboardStickyView>
      </RtePortal>
    );
  }

  return themedToolbar;
}
