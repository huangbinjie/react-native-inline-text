/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default heading, list and quote format controls.
 */
/**
 * EditorTypographyDrawer — 排版设置抽屉。
 *
 * Figma 15879:13387 — 预设和字号 / 字体、列表和段落工具 / BIUS、引用和颜色。
 *
 * 高亮状态 source of truth（**Format 抽屉严格 block-level·整块 uniform 语义**）：
 *
 * Format 抽屉作用于「整块」，与用户选了什么 runs **完全无关**。但**不能**直接用
 * `block.style` (selectedStyle)：`handleChangeBlockTextHtml` 每次都会用
 * `getTextStyleAtSelection(runs, caret-at-end)` 重算 typing style 写回 block.style ——
 * 所以 caret 停在 bb (bold) 后时 block.style.bold 会被污染为 true，Format 抽屉错误高亮。
 *
 * 因此正确语义是「整块 runs 是否**全部**带某样式」(uniform style)。抽屉由父组件传入
 * `uniformBlockStyle` 父组件用 `getToolbarTextStyleAtSelection(runs, {0, totalTextLength}, block.style)`
 * 计算 —— 它内部用 `selected.every(run => run.style.bold)` 判断。
 *
 * - **B/I/U/S**：`uniformBlockStyle.bold === true` 等。仅当整块所有 runs 都带 bold 才高亮。
 * - **Color**：`selectedStyle.color`（block.style.color / 段落 baseline 色）。不用
 *   `uniformBlockStyle.color`—— 当 toolbar inline color 与 baseline 混存时 runs 不统一，
 *   uniform 会返回 undefined 导致 A 丢失颜色。
 * - **Heading / Quote / List**：React state（block.heading / block.blockQuote /
 *   block.listType）。段落级语义, 是 source-of-truth —— native 不再参与 list/quote。
 * - **Align**：`uniformBlockStyle.align`（整块段落对齐）。整段是同一种对齐才高亮。
 */
import { useBoolean } from "ahooks";
import React, { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Portal } from "react-native-paper";

import BoldLineSvg from "../../../../assets/svgs/icons/editor/bold_line.svg";
import IndentDecreaseLineSvg from "../../../../assets/svgs/icons/editor/indent_decrease_line.svg";
import IndentIncreaseLineSvg from "../../../../assets/svgs/icons/editor/indent_increase_line.svg";
import ItalicLineSvg from "../../../../assets/svgs/icons/editor/italic_line.svg";
import ListCheckLineSvg from "../../../../assets/svgs/icons/editor/list_check_line.svg";
import ListOrderedLineSvg from "../../../../assets/svgs/icons/editor/list_ordered_line.svg";
import QuoteRightLineSvg from "../../../../assets/svgs/icons/editor/quote_right_line.svg";
import StrikethroughLineSvg from "../../../../assets/svgs/icons/editor/strikethrough_line.svg";
import UnderlineLineSvg from "../../../../assets/svgs/icons/editor/underline_line.svg";
import { CloseLineIcon } from "../../../atoms/icons/CloseLineIcon";
import { AppIcon } from "../../../atoms/ui/AppIcon";
import { AppIconButton } from "../../../atoms/ui/AppIconButton";
import { AppPressable } from "../../../atoms/ui/AppPressable";
import { Typography } from "../../../atoms/ui/Typography";
import type { EditorTextHeadingTag } from "./types";
import { RtePortal } from "../../editor/RtePortal";
import TextColorIcon from "../../editor/TextColorIcon";
import { EDITOR_BODY_FONT_SIZE } from "../../editor/constants";
import { useOptionalRteHost } from "../../editor/core/context/RteHostContext";
import { useRteFontResolver } from "../../editor/core/fonts/useRteFontResources";
import type { EditorTextFormatState } from "../../editor/core/text/inlineTextInputTypes";
import type {
  EditorTextFontFamily,
  EditorTextStyle,
} from "../../editor/core/text/types";
import { isDefaultTextColor } from "../../editor/utils/colors";
import { colors, fontWeight } from "../../../../themes/appTheme";
import { text } from "../../../../themes/designTheme";
import { NativeBlurView } from "../../../../utils/bridges/blurView";

import { EditorFontOptions, fontPreviewRequests } from "./EditorFontOptions";
import type { TextToolbarExtensions } from "./toolbarExtensions";
import { EditorFontSizeMenu } from "./EditorFontSizeMenu";
import { EditorParagraphMenu } from "./EditorParagraphMenu";
import { PRESET_TO_HEADING, findActiveHeadingKey } from "./textFormatHelpers";
import { styles } from "./typographyDrawerStyles";

/**
 * 预设由 `onSelectPreset` 按 PRESET_TO_HEADING 应用到正文。
 *
 * - `title`（Title）→ h1
 * - `subheading`（Subtitle）→ h2
 * - `heading`（Heading）→ h3
 * - `body` → 退出当前激活的 heading（普通段落）
 */
export type EditorTypographyPresetId =
  | "title"
  | "heading"
  | "subheading"
  | "body";

interface EditorTypographyDrawerProps
  extends Pick<TextToolbarExtensions, "ToolbarBackground"> {
  /**
   * 当前块的 heading tag（来自 React state `block.heading`），作为 PresetChip
   * 高亮的 source of truth。
   *
   * 必须用 React state 而不是 native `enrichedStyleState` 来决定 preset：
   * `applyWholeBlockColor` 内部 `ref.setValue(html)` 会**清空 typingAttributes**
   * 并把 selectedRange 重置到末尾，导致 native `tryUpdatingActiveStyles`
   * 在 caret 命中末尾时回落到 defaultTypingAttributes（**不带 H1 paragraphStyle**），
   * 于是 onChangeState 报 `h1.isActive=false`，drawer 会把 Title 高亮误转 Body。
   */
  activeHeading?: EditorTextHeadingTag | null;
  /**
   * 当前块的 listType（'bullet'/'number'/null）。Bullet/Number tile 高亮的
   * source of truth（与 B/I/U/S 一样严格按 React state，不用 native state）。
   */
  activeListType?: "bullet" | "number" | null;
  /**
   * 当前块是否处于 quote 态（block.blockQuote）。Quote tile 高亮 source of truth。
   */
  activeQuote?: boolean;
  /**
   * 由 Format 抽屉触发过的"整段统一 inline style"快照（`block.appliedInlineStyle`）。
   *
   * B/I/U/S tile 高亮严格遵守这份数据：仅当抽屉（applyWholeBlockUniformStyle）
   * 把对应字段置为 true 时 B/I/U/S tile 才 active。普通段在 toolbar 全选按 S / 用户
   * 选某个 run 改 inline style **都不**点亮抽屉 S —— 因为抽屉代表段落级语义，
   * toolbar 代表内容级，两者必须解耦，否则用户会看到"我没用抽屉但抽屉高亮了"
   * 的疑惑（违反 mental model）。
   *
   * heading 段例外：抽屉 B tile 由 `uniformBlockStyle.bold` 兜底 active（heading
   * 段在视觉上确实是粗）。
   */
  appliedInlineStyle?: {
    bold: boolean;
    italic: boolean;
    strikethrough: boolean;
    underline: boolean;
  };
  enrichedStyleState: EditorTextFormatState | null;
  /**
   * 整块 **uniform style**（`getToolbarTextStyleAtSelection(runs, {0, totalLen}, block.style)`
   * 算出的「整块所有 runs 一致」的 style）。B/I/U/S / Color 高亮严格遵守这个 semononics：
   * 仅当整块所有 runs 都带该样式才高亮。**不能**用 `selectedStyle`（它会被
   * handleChangeBlockTextHtml 写成 caret 所在 run 的 typing style，导致 caret 在
   * bb (bold) 后时抽屉错误点亮 B）。
   */
  uniformBlockStyle: EditorTextStyle;
  onClose: () => void;
  onEditColor?: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  onSelectFontFamily: (fontFamily: EditorTextFontFamily) => void;
  fontFamily: EditorTextFontFamily | null;
  onSelectFontSize: (fontSize: number) => void;
  onSelectPreset: (preset: EditorTypographyPresetId) => void;
  /**
   * 段落级对齐切换：左 / 中 / 右三态。active 状态读 `uniformBlockStyle.align`
   *（整块段落属性，所有 runs 共享同一个 align，整块语义稳定）。
   */
  onSelectAlign: React.ComponentProps<
    typeof EditorParagraphMenu
  >["onSelectAlign"];
  onToggleBold: () => void;
  onToggleBulletList: () => void;
  onToggleItalic: () => void;
  onToggleNumberList: () => void;
  onToggleQuote: () => void;
  onToggleStrikethrough: () => void;
  onToggleUnderline: () => void;
  /**
   * 选中块的 React state baseline style（`block.style`）。用作 Early-return guard、
   * fallback、以及 Color 下划线色（读 `selectedStyle.color` = 段落 baseline 色）。
   * B/I/U/S 高亮不看这里，改看 `uniformBlockStyle`。
   */
  selectedStyle: EditorTextStyle | null;
  visible: boolean;
}

const TYPOGRAPHY_PRESET_OPTIONS: ReadonlyArray<{
  id: EditorTypographyPresetId;
  label: string;
  weight: number;
}> = [
  { id: "title", label: "Title", weight: fontWeight.xxl },
  { id: "subheading", label: "Subtitle", weight: fontWeight.xl },
  { id: "heading", label: "Heading", weight: fontWeight.sm },
  { id: "body", label: "Body", weight: fontWeight.sm },
];

function resolveActivePreset(
  state: EditorTextFormatState | null,
  activeHeading?: EditorTextHeadingTag | null,
  fontSize = EDITOR_BODY_FONT_SIZE
): EditorTypographyPresetId | null {
  // 优先信任 React state 的 heading：用户主动 toggle preset 后，
  // `handleChangeBlockTextHtml` 写回的 `block.heading` 是稳定 source of truth。
  // native state 在 `applyWholeBlockColor` 调 `ref.setValue` 后会短暂失真
  // （见 props.activeHeading 注释），故 state 只作为 fallback。
  const heading = activeHeading ?? findActiveHeadingKey(state);
  if (!heading && fontSize !== EDITOR_BODY_FONT_SIZE) return null;
  return (
    TYPOGRAPHY_PRESET_OPTIONS.find(
      (option) => PRESET_TO_HEADING[option.id] === heading
    )?.id ?? null
  );
}

function PresetChip({
  active = false,
  label,
  onPress,
  weight,
}: {
  active?: boolean;
  label: string;
  onPress: () => void;
  weight: number;
}) {
  return (
    <AppPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.presetChip, active ? styles.actionTileActive : null]}
    >
      <Typography
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        color={colors.shades[900]}
        numberOfLines={1}
        style={{ fontSize: 15 }}
        weight={weight}
      >
        {label}
      </Typography>
    </AppPressable>
  );
}

function ActionTile({
  accessibilityLabel,
  active = false,
  children,
  colorTile = false,
  disabled = false,
  onPress,
}: {
  accessibilityLabel: string;
  active?: boolean;
  children: ReactNode;
  colorTile?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <AppPressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionTile,
        colorTile ? styles.colorTile : null,
        active ? styles.actionTileActive : null,
        disabled ? styles.actionTileHeadingLocked : null,
      ]}
      pressedOpacity={disabled ? 1 : undefined}
    >
      {children}
    </AppPressable>
  );
}

export function EditorTypographyDrawer(props: EditorTypographyDrawerProps) {
  if (!props.visible || !props.selectedStyle) return null;
  return <TypographyPanel {...props} selectedStyle={props.selectedStyle} />;
}

function TypographyPanel({
  ToolbarBackground = NativeBlurView,
  activeHeading,
  activeListType,
  activeQuote,
  appliedInlineStyle,
  enrichedStyleState,
  fontFamily,
  uniformBlockStyle,
  onClose,
  onEditColor,
  onIndent,
  onOutdent,
  onSelectFontFamily,
  onSelectFontSize,
  onSelectPreset,
  onSelectAlign,
  onToggleBold,
  onToggleBulletList,
  onToggleItalic,
  onToggleNumberList,
  onToggleQuote,
  onToggleStrikethrough,
  onToggleUnderline,
  selectedStyle,
}: EditorTypographyDrawerProps & { selectedStyle: EditorTextStyle }) {
  const [showFonts, { set: setShowFonts }] = useBoolean(false);
  const defaultFamily = useOptionalRteHost()?.defaultFontFamily;
  const resolveFont = useRteFontResolver(
    fontPreviewRequests(showFonts, fontFamily, defaultFamily)
  );
  const fontLabel = fontFamily === "system" ? "Default" : fontFamily ?? "Mixed";

  const activePreset = resolveActivePreset(
    enrichedStyleState,
    activeHeading,
    selectedStyle.fontSize
  );

  // Format 抽屉在 heading 段落（Title / Heading / Subheading / 任意非 body 的
  // heading tag）**仅** disable Bold tile：heading 段落的粗体来自 native paragraph
  // style, 用户在抽屉里 toggle B 只会叠加 inline bold —— iOS textStorage 视觉会
  // 回落到更重的字重（Black/Heavy），而 toggle off 又移不掉 paragraph 粗体，纯反向
  // 操作没意义。Italic / Underline / Strikethrough 与 heading paragraph style 无冲突,
  // 仍可正常 toggle。
  //
  // 策略：B tile 仍保持 active 反映「视觉粗体」状态，但 disabled 不响应点击
  // （onPress 在 AppPressable.disabled=true 时本就不触发，hook 内 handler 不必改）。
  const isHeadingBlock = activeHeading != null;
  // B tile disabled 时 icon 用 tertiary 文字色，tile 仍是 active 外观（蓝边框 + 浅蓝底）
  // 让用户看见「段落是粗的，但不让你改 inline」的视觉语义。
  const boldIconColor = isHeadingBlock ? text.tertiary : colors.shades[900];

  return (
    <RtePortal>
      {/* The menu and Format must share the same native window layer. */}
      <Portal.Host>
        <View pointerEvents="box-none" style={styles.overlay}>
          <View style={styles.panelShadow}>
            <View style={[styles.panel, showFonts && styles.fontsPanel]}>
              <ToolbarBackground
                variant="glass"
                blurStyle="light"
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
              />
              {showFonts ? (
                <EditorFontOptions
                  activeFamily={fontFamily}
                  defaultFamily={defaultFamily}
                  onBack={() => setShowFonts(false)}
                  onSelect={(family) => {
                    if (family !== fontFamily) onSelectFontFamily(family);
                    setShowFonts(false);
                  }}
                  resolveFont={resolveFont}
                />
              ) : (
                <>
                  <View style={styles.header}>
                    <Typography
                      color={colors.shades[900]}
                      style={{ fontSize: 15 }}
                      weight={700}
                    >
                      Format
                    </Typography>

                    <AppIconButton
                      accessibilityLabel="Close format panel"
                      icon={CloseLineIcon}
                      iconColor={colors.shades[900]}
                      iconSize={24}
                      onPress={onClose}
                      size="xl"
                      style={styles.closeButton}
                    />
                  </View>

                  <View style={styles.presetLayout}>
                    <View style={styles.presetOptions}>
                      {TYPOGRAPHY_PRESET_OPTIONS.map((option) => (
                        <PresetChip
                          active={activePreset === option.id}
                          key={option.id}
                          label={option.label}
                          onPress={() => onSelectPreset(option.id)}
                          weight={option.weight}
                        />
                      ))}
                    </View>
                    <View style={styles.presetDivider} />
                    <EditorFontSizeMenu
                      ToolbarBackground={ToolbarBackground}
                      onSelectFontSize={onSelectFontSize}
                      selectedFontSize={
                        activePreset === null
                          ? selectedStyle.fontSize
                          : undefined
                      }
                    />
                  </View>

                  <View style={styles.rows}>
                    <View style={styles.actionRow}>
                      <ActionTile
                        accessibilityLabel="Font family"
                        onPress={() => setShowFonts(true)}
                      >
                        <Typography
                          weight={600}
                          style={{
                            fontSize: 15,
                            fontFamily: resolveFont(
                              fontFamily === "system"
                                ? defaultFamily
                                : fontFamily ?? undefined
                            ),
                          }}
                        >
                          Aa
                        </Typography>
                        <Typography numberOfLines={1} style={{ fontSize: 10 }}>
                          {fontLabel}
                        </Typography>
                      </ActionTile>
                      <ActionTile
                        accessibilityLabel="Bullet list"
                        active={activeListType === "bullet"}
                        onPress={onToggleBulletList}
                      >
                        <AppIcon
                          Icon={ListCheckLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Numbered list"
                        active={activeListType === "number"}
                        onPress={onToggleNumberList}
                      >
                        <AppIcon
                          Icon={ListOrderedLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <EditorParagraphMenu
                        align={uniformBlockStyle.align}
                        onSelectAlign={onSelectAlign}
                      />
                      <ActionTile
                        accessibilityLabel="Decrease indent"
                        onPress={onOutdent}
                      >
                        <AppIcon
                          Icon={IndentDecreaseLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Increase indent"
                        onPress={onIndent}
                      >
                        <AppIcon
                          Icon={IndentIncreaseLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>
                    </View>
                    <View style={styles.actionRow}>
                      <ActionTile
                        accessibilityLabel="Bold"
                        // primary: appliedInlineStyle（抽屉自身触发过，始终最新）
                        // fallback: uniformBlockStyle（整块 runs 统一 bold）用于抽屉
                        // 首次打开且从未从抽屉 toggle 过时的初始高亮。
                        // 不能用 OR 合并——toggle off 后 appliedInlineStyle=false 但
                        // uniformBlockStyle 可能仍为 true（runs 因 SUPPRESSED
                        // onChangeHtml 未更新），会导致高亮无法取消。
                        active={
                          appliedInlineStyle?.bold != null
                            ? appliedInlineStyle.bold === true ||
                              (isHeadingBlock &&
                                uniformBlockStyle.bold === true)
                            : uniformBlockStyle.bold === true
                        }
                        disabled={isHeadingBlock}
                        onPress={onToggleBold}
                      >
                        <AppIcon
                          Icon={BoldLineSvg}
                          color={boldIconColor}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Italic"
                        // primary: appliedInlineStyle（抽屉自身触发过，始终最新）
                        // fallback: uniformBlockStyle（整块 runs 统一 italic）用于
                        // 抽屉首次打开且从未从抽屉 toggle 过时的初始高亮。
                        active={
                          appliedInlineStyle?.italic != null
                            ? appliedInlineStyle.italic === true
                            : uniformBlockStyle.italic === true
                        }
                        onPress={onToggleItalic}
                      >
                        <AppIcon
                          Icon={ItalicLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Underline"
                        active={
                          appliedInlineStyle?.underline != null
                            ? appliedInlineStyle.underline === true
                            : uniformBlockStyle.underline === true
                        }
                        onPress={onToggleUnderline}
                      >
                        <AppIcon
                          Icon={UnderlineLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Strikethrough"
                        active={
                          appliedInlineStyle?.strikethrough != null
                            ? appliedInlineStyle.strikethrough === true
                            : uniformBlockStyle.strikethrough === true
                        }
                        onPress={onToggleStrikethrough}
                      >
                        <AppIcon
                          Icon={StrikethroughLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>

                      <ActionTile
                        accessibilityLabel="Quote"
                        active={activeQuote === true}
                        onPress={onToggleQuote}
                      >
                        <AppIcon
                          Icon={QuoteRightLineSvg}
                          color={colors.shades[900]}
                          size="lg"
                        />
                      </ActionTile>
                      {onEditColor ? (
                        <ActionTile
                          accessibilityLabel="Text color"
                          colorTile
                          // 读 block.style.color（段落 baseline）而非 uniformBlockStyle.color。
                          // uniformBlockStyle 对整段 runs 做一致性判定：当用户通过 toolbar 设了
                          // inline color 后，block 里同时存在 baseline run + colored run，
                          // hasUniformColor = false → uniformBlockStyle.color = undefined → A 丢失颜色。
                          // 这里始终反映「段落的当前 baseline 色」，与 Format 入口语义一致。
                          active={Boolean(
                            selectedStyle?.color &&
                              !isDefaultTextColor(selectedStyle.color)
                          )}
                          onPress={onEditColor}
                        >
                          <TextColorIcon
                            color={selectedStyle?.color}
                            size={30}
                          />
                        </ActionTile>
                      ) : null}
                    </View>
                  </View>
                </>
              )}
            </View>
            {!showFonts && (
              <View
                pointerEvents="none"
                style={[styles.puller, styles.formatPuller]}
              />
            )}
          </View>
        </View>
      </Portal.Host>
    </RtePortal>
  );
}
