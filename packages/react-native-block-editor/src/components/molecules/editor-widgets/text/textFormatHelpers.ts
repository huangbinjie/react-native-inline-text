/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Shared native text command helpers for the default text controls.
 */
import type { EditorTypographyPresetId } from "../../editor/core/text/textControls";
import type { EditorTextHeadingTag } from "./types";
import type {
  EditorTextFormatState,
  EditorTextInputHandle,
} from "../../editor/core/text/inlineTextInputTypes";
import type {
  EditorBlock,
  EditorTextSelectionRange,
  EditorTextStyle,
} from "../../editor/edit/types";

/**
 * stable callback 类型：ref 实例可能为 null（block 未进入编辑），
 * command body 内可安全假定非空（在 runCommand 前已守卫）。
 */
export type EnrichedCommand = (
  ref: EditorTextInputHandle,
  selection: EditorTextSelectionRange | null,
) => void;

/** 整块统一改样式的 updater 类型：当前块 style → 新块 style。 */
export type WholeBlockStyleUpdater = (
  current: EditorTextStyle,
) => EditorTextStyle;

export type AnyEditorBlock = EditorBlock<unknown>;

/** preset → heading tag。body 表示「普通段落」（退出任意 heading）。 */
export const PRESET_TO_HEADING: Record<
  EditorTypographyPresetId,
  EditorTextHeadingTag | null
> = {
  body: null,
  heading: 'h3',
  subheading: 'h2',
  title: 'h1',
};

// NOTE: 进入 / 退出 heading 两个方向现在都走 `applyBlockHeading` 反推 setValue
// （详见 handleSelectTypographyPreset 注释）。不再用 native toggleH1/H2/H4：
//  - enter 方向：native toggle 只 attach 段落字号、不会给内容套 `<b>`，
//    而 heading 加粗已改由 inline `<b>` 承担（EDITOR_HEADING_HTML_STYLE
//    hN.bold=false），故必须走 setValue 才能渲染加粗。
//  - exit 方向：iOS toggleH1/H2 在 exit 时行为不稳定（不改段落 type/tag、
//    不清 inline font-size:24），本就走 applyBlockHeading 反推 setValue。

const HEADING_STATE_KEYS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
] as const satisfies ReadonlyArray<EditorTextHeadingTag>;

/** 在 enriched state 中找到当前激活的 heading；找不到返回 null。 */
export function findActiveHeadingKey(
  state: EditorTextFormatState | null,
): EditorTextHeadingTag | null {
  return HEADING_STATE_KEYS.find(tag => tag === state?.tag) ?? null;
}
