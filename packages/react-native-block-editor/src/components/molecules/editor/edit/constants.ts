/**
 * edit/constants — 编辑器通用常量。
 *
 * 文本块专属常量（TEXT_SIZE_PRESETS、TEXT_COLOR_OPTIONS 等）的 source-of-truth
 * 在 `core/text/constants.ts`，此处 re-export 以保持兼容。
 */

/** Visible accessory toolbar height, also reserved when revealing moved blocks. */
export const EDITOR_TOOLBAR_VISIBLE_HEIGHT = 58;

// Re-export text constants from core/text/constants.ts
export {
  DEFAULT_EDITOR_TEXT_STYLE,
  TEXT_SIZE_PRESETS,
  TEXT_ALIGN_OPTIONS,
  TEXT_COLOR_OPTIONS,
  TEXT_FONT_OPTIONS,
} from "../core/text/constants";

/**
 * split 之后拒收 stale onChangeHtml 的时间窗口（毫秒）。
 *
 * Enter split 时焦点切到 afterBlock，但原 native input 还没卸载完成，会继续
 * emit 含 pre-split 全文的 onChangeHtml（被 native `\n` 插入回写）—— 这种事件
 * 会把刚截短的 beforeBlock 又覆盖回原文。在此窗口内对原 blockId（beforeBlock 与
 * 切到的新 afterBlock id）按下 onChangeHtml，避免回流污染。
 *
 * **值取 200ms**：基础窗口仅覆盖一帧 + React commit + native bridge dispatch
 * 的常见耗时。heading preset 切换的延迟 stale emit (>300ms) 不再靠拉长时间窗
 * 来压（拉到 500ms 会误吞用户后续 toolbar 操作的 emit），而是在
 * `handleChangeBlockTextHtml` 加了 **normalize-aware short-circuit** —— 该短路
 * 看 content：parsed.runs 按当前 effectiveHeading normalize 后与 currentBlock.runs
 * 等价则直接 return。这样既能可靠过滤掉 heading 切换的回流污染，又不会误吃用户
 * 在 500ms 内的合法 BIUS 输入。
 *
 * 200ms 仍然用于 split/merge/align/等的「即将 unmount 旧 native input」场景
 * 守卫——这些场景下 onChangeHtml 没有 normalize 等价兜底（parsed.heading 与
 * RState.heading 可能差），只能靠短窗口抑制。
 */
export const STALE_HTML_SUPPRESS_MS = 200;
