/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default heading presentation for the text node set.
 */
import type { TextStyle } from 'react-native';

import type { EditorTextElementStyles } from "../../editor/core/text/inlineTextInputTypes";
import { htmlHeadingTypography } from "../../editor/view/styles";
import { colors } from "../../../../themes/appTheme";

/** Structured heading typography and its default text color. */
export const HEADING_TEXT_STYLE_MAP: Record<string, TextStyle> =
  Object.fromEntries(
    Object.entries(htmlHeadingTypography).map(([tag, typography]) => [
      tag,
      { ...typography, color: colors.shades[900] },
    ]),
  );

/**
 * 给 EnrichedTextInput 用的 heading htmlStyle。
 *
 * 与 `HEADING_TEXT_STYLE_MAP` 同源：编辑态字号必须与 view 层
 * `htmlTagStyles`（react-native-render-html）一致，否则用户编辑时看到的字号
 * 与保存后只读渲染不一致。
 *
 * react-native-enriched 默认 heading 字号（h1=32, h2=24, h3=20, h4=16,
 * h5=14, h6=12）远大于项目设计字号（已对齐 web：30/20/16/14/12/12，
 * 参见共享的 htmlHeadingTypography），故必须显式覆盖，避免 toggleH1/H2/H4
 * 切换后视觉跳变。
 *
 * ## 为什么 `bold: false`（而不是跟随 HEADING_TEXT_STYLE_MAP 的 700）
 *
 * heading 的加粗**改由 inline `<b>` 承担**，不走 native 的 heading-bold：
 *
 * 1. **native heading-bold 在大字号上渲染不可靠**：`htmlStyle.hN.bold=true`
 *    会让 `HeadingStyleBase.applyStyling` 走 `setBold` 拿 SF Pro Display
 *    光学变体，h1（30pt）实测几乎不加粗；而 inline `<b>`（BoldStyle）在同一
 *    字号下能稳定 700（配合 FontExtension.mm patch 的 systemFontOfSize:weight:）。
 * 2. **`bold:true` 会屏蔽 heading 内的 inline bold**：native
 *    `EnrichedTextInputView.mm` 在 `htmlStyle.hN.bold=true` 时动态注册
 *    `addStyleBlock:H1 to:Bold` + `addStyleConflict:Bold to:H1`——即「h1 里的
 *    `<b>` 被吞掉」。设为 false 才解开这个屏蔽，让 `<h1><b>…</b></h1>` 的
 *    inline bold 真正生效。
 *
 * heading 内容恒为加粗由 JS 侧保证：`applyHeadingStyleToRuns` 对所有 heading
 * run 强制 `bold:true` → `getRunHtml` 序列化出 `<b>`；toolbar 的 B 键在
 * `block.heading != null` 时禁用，用户无法关掉。native 侧只负责 fontSize。
 *
 * HeadingStyle 仅支持 fontSize + bold；lineHeight 由 native baseline
 * 自行计算（不受控），与 view 层 lineHeight 不一致是 known limitation。
 */
export const EDITOR_HEADING_HTML_STYLE: EditorTextElementStyles = {
  h1: {
    fontSize: HEADING_TEXT_STYLE_MAP.h1.fontSize,
    bold: false,
  },
  h2: {
    fontSize: HEADING_TEXT_STYLE_MAP.h2.fontSize,
    bold: false,
  },
  h3: {
    fontSize: HEADING_TEXT_STYLE_MAP.h3.fontSize,
    bold: false,
  },
  h4: {
    fontSize: HEADING_TEXT_STYLE_MAP.h4.fontSize,
    bold: false,
  },
  h5: {
    fontSize: HEADING_TEXT_STYLE_MAP.h5.fontSize,
    bold: false,
  },
  h6: {
    fontSize: HEADING_TEXT_STYLE_MAP.h6.fontSize,
    bold: false,
  },
};
