/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Curated default text-node APIs for host composition.
 */
export { textNodeDefinitions } from "./components/molecules/editor-widgets/text/textDefinitions";
export { TextEditingControls } from "./components/molecules/editor-widgets/text/TextEditingControls";
export type {
  TextToolbarAction,
  TextToolbarBackgroundProps,
} from "./components/molecules/editor-widgets/text/toolbarExtensions";
export {
  parsePasteHtmlToBlocks,
  fallbackPlainTextToBlock,
} from "./components/molecules/editor-widgets/text/paste";
export type {
  ParsePasteHtmlOptions,
  ParsePasteHtmlResult,
} from "./components/molecules/editor-widgets/text/paste";
export {
  extractAttr,
  decodeHtmlEntities,
  tokenizeHtml,
} from "./components/molecules/editor-widgets/text/paste/tokenizer";
export { EnrichedTextSegment } from "./components/molecules/editor-widgets/text/EnrichedTextSegment";
export { HEADING_TEXT_STYLE_MAP } from "./components/molecules/editor-widgets/text/headingConstants";
export {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "./components/molecules/editor-widgets/text/nativeTextCodec";
export { buildTextParagraphNodes } from "./components/molecules/editor-widgets/text/paragraphEncoding";
export { serializeSingleTextBlock } from "./components/molecules/editor-widgets/text/textBlockEncoding";
export { createTextBlock } from "./components/molecules/editor-widgets/text/textBlockFactory";
export type {
  EditorTextBlock,
  EditorTextBlockData,
} from "./components/molecules/editor-widgets/text/types";
