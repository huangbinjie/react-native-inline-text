/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Table cells and row metadata encoding with the default text node codec.
 */
import { parseEnrichedHtmlToTextBlock } from "../../text/nativeTextCodec";

import { DEFAULT_EDITOR_TEXT_STYLE } from '../../../editor/core/text/constants';
import type { RichTextNode } from '../../../editor/types';
import { buildTextParagraphNodes } from '../../text/paragraphEncoding';
import type {
  EditorTableBlock,
  EditorTableBlockData,
  EditorTableCell,
  EditorTableRow,
} from './types';

// ---------------------------------------------------------------------------
// Table（first-class）
// ---------------------------------------------------------------------------

/**
 * 将单个 cell 的纯文本拆为符合 web 格式的 RichTextNode[] children。
 *
 * - 按换行拆为多个 katana-paragraph；每段内部为单个 extended-text inline。
 * - 空字符串 → 输出空数组（cell.children=[] 表示空 cell）。
 *
 * 与 web Lexical 结构一致：
 * katana-table-cell.children = [katana-paragraph.children = [extended-text], ...]
 */
export function getTableCellChildren(cell: EditorTableCell): RichTextNode[] {
  if (cell.children !== undefined) return cell.children;
  if (cell.html === undefined && cell.sourceNode?.children) {
    return cell.sourceNode.children;
  }

  const rawHtml = cell.html ?? cell.text;
  if (!rawHtml) {
    return [];
  }

  const parsed = parseEnrichedHtmlToTextBlock(
    rawHtml,
    DEFAULT_EDITOR_TEXT_STYLE,
  );

  return buildTextParagraphNodes({
    widgetKey: 'text',
    id: 'table-cell',
    data: {
      blockQuote: false,
      heading: parsed.heading,
      listType: null,
      runs: parsed.runs,
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: parsed.text,
    },
  });
}

/**
 * 从 EditorTableBlock.rows 回写到 katana-table sourceNode 结构。
 *
 * sourceOfTruth 仍是 sourceNode 本身（width / version / 其他 metadata），
 * 这里只用 block.rows 覆写 children 部分。保留 web round-trip 兼容性。
 */
export function buildTableSourceNodeFromBlock(
  block: EditorTableBlock,
): RichTextNode {
  const data = block.data;
  const base = (data.sourceNode ?? {}) as RichTextNode;

  return {
    ...base,
    children: data.rows.map(row => ({
      ...(row.sourceNode ?? {}),
      children: row.cells.map(cell => ({
        ...(cell.sourceNode ?? {}),
        children: getTableCellChildren(cell),
        type: 'katana-table-cell',
      })),
      type: 'katana-table-row',
    })),
    type: 'katana-table',
    width: data.width ?? base.width ?? '100%',
  };
}

export function withTableRows(
  data: EditorTableBlockData,
  rows: EditorTableRow[],
  sourceNode = data.sourceNode,
): EditorTableBlockData {
  const next = {
    ...data,
    rows,
    colCount: rows.reduce((max, row) => Math.max(max, row.cells.length), 0),
    sourceNode,
  };
  return {
    ...next,
    sourceNode: buildTableSourceNodeFromBlock({
      id: 'table',
      widgetKey: 'table',
      data: next,
    }),
  };
}
