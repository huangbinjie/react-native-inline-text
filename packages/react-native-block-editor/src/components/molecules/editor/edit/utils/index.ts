/**
 * edit/utils — editor block 工厂 + 序列化。
 *
 * 原来的大杂烩已按职责拆到 `./utils/*` 子文件：
 * - `./builder`          → 通用文本块工厂（createTextBlock）
 * - `./serializer`       → 反序列化辅助 + bodyJson 序列化（buildEditorBodyJson）
 * - `./block-insertion`  → 把 nextBlocks 插入到当前位置的纯计算
 *                          （从 RichTextEditor.insertBlocksAtCurrentLocation 抽出）
 *
 * 此外 text-run 操作 / native style 转换的 re-export 保留不变。
 *
 * 外部消费者继续从 `./utils` 导入，无需改路径。
 */
// Re-export 送给消费者（最小破坏性迁移）
export {
  // text-runs
  createEditorBlockId,
  createTextRunsFromText,
  getPlainTextFromRuns,
  collapseSelectionToEnd,
  splitTextBlockAtSelection,
  getTextStyleAtSelection,
  getToolbarInlineColorAtSelection,
  getToolbarTextStyleAtSelection,
  getInputLayoutTextStyleAtSelection,
  getLinkAtSelection,
  getLinkRangeAtSelection,
  applyStyleToTextRuns,
  applyUniformStyleToWholeBlock,
  applyLinkToTextRuns,
  removeLinkFromTextRuns,
  reconcileTextChangeWithPlainText,
  reconcileTextRunsWithPlainText,
  reconcileSelectionAfterPlainTextEdit,
  cloneTextStyle,
  type AppliedInlineStylePatch,
} from "../../core/text/text-runs";

export { getEditorNativeTextStyle } from "../../core/text/text-styles";

// Re-export text constant（给外部消费者直通）
export {
  DEFAULT_EDITOR_TEXT_STYLE,
  TEXT_SIZE_PRESETS,
  TEXT_ALIGN_OPTIONS,
  TEXT_COLOR_OPTIONS,
  TEXT_FONT_OPTIONS,
} from "../../core/text/constants";

export { createTextBlock } from './builder';

export {
  buildRichTextNodesFromEditorBlock,
  buildEditorBodyJson,
} from './serializer';

export {
  computeBlockInsertion,
  type BlockInsertionOptions,
  type BlockInsertionResult,
} from './block-insertion';
