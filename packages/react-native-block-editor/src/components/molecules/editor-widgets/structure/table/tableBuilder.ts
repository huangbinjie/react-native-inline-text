/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Table source-node parsing and block construction.
 */
import { isString } from 'es-toolkit';

import { createEditorBlockId } from '../../../editor/core/text/text-runs';
import type { RichTextNode } from '../../../editor/types';
import type {
  EditorTableBlock,
  EditorTableCell,
  EditorTableRow,
} from './types';

// ---------------------------------------------------------------------------
// Table block
// ---------------------------------------------------------------------------

/**
 * 从 cell.children 拍平出纯文本：把 katana-paragraph → text/extended-text 节点
 * 拼为单字符串。换行符保留 \n。
 */
function extractTextFromTableCellChildren(
  children: RichTextNode[] | undefined,
): string {
  if (!children?.length) {
    return '';
  }

  return children
    .map(para => {
      const inlineNodes = para.children ?? [];
      return inlineNodes
        .map(node => {
          if (isString(node.text)) {
            return node.text;
          }

          return '';
        })
        .join('');
    })
    .join('\n');
}

/**
 * 从 sourceNode（katana-table）解析 rows + colCount + width。
 *
 * sourceOfTruth 仍是 sourceNode；这里仅作派生视图，供编辑层使用。
 */
function parseTableFromSourceNode(sourceNode: RichTextNode): {
  rows: EditorTableRow[];
  colCount: number;
  width?: string;
} {
  const rows: EditorTableRow[] = (sourceNode.children ?? []).map(row => {
    const cells = (row.children ?? []).map<EditorTableCell>(cell => {
      const paragraph = cell.children?.[0];
      return {
        id: createEditorBlockId('table-cell'),
        children: isString(paragraph?.html) ? undefined : cell.children,
        text: extractTextFromTableCellChildren(cell.children),
        html: isString(paragraph?.html) ? paragraph.html : undefined,
        sourceNode: cell,
      };
    });

    return {
      cells,
      id: createEditorBlockId('table-row'),
      sourceNode: row,
    };
  });

  const colCount = rows.reduce((max, r) => Math.max(max, r.cells.length), 0);
  const width = isString(sourceNode.width) ? sourceNode.width : undefined;

  return { colCount, rows, width };
}

export function createTableBlock(sourceNode: RichTextNode): EditorTableBlock {
  const { colCount, rows, width } = parseTableFromSourceNode(sourceNode);

  return {
    id: createEditorBlockId('table'),
    widgetKey: 'table',
    data: { colCount, rows, sourceNode, width },
  };
}
