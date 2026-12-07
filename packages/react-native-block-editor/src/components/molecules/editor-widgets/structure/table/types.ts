/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Table rows, cells and block data owned by the table definition.
 */
import type { EditorBlock } from '../../../editor/edit/types';
import type { RichTextNode } from '../../../editor/types';

/**
 * First-class table block：把 katana-table-row/cell 结构化为二维 cell 数组。
 *
 * - **sourceNode 作 source-of-truth**：编辑只改 sourceNode 上的 children/width,
 *   serializer 直接原样输出 → web round-trip 零变形风险。
 * - `rows` 是 sourceNode 的解析视图，只在编辑层使用，不参与持久化。
 * - 与 web 输出格式保持一致：type='katana-table', width='100%',
 *   children=[katana-table-row → katana-table-cell → katana-paragraph]。
 */
export interface EditorTableCell {
  /** 编辑器运行时 identity；只存在于 EditorBlock，不序列化到 bodyJson。 */
  id: string;
  children?: RichTextNode[];
  /** 当前值的纯文本表示（从 cell.children 内 inline runs 拍平）。 */
  text: string;
  /** cell 的 HTML 内容（EnrichedInput defaultValue）。由 sourceNode 回流更新。 */
  html?: string;
  /** 未编辑时保留原始 cell 节点，避免丢失宽度、表头等 metadata。 */
  sourceNode?: RichTextNode;
}

export interface EditorTableRow {
  /** 编辑器运行时 identity；只存在于 EditorBlock，不序列化到 bodyJson。 */
  id: string;
  cells: EditorTableCell[];
  /** 未编辑时保留原始 row 节点，避免行级 metadata 丢失。 */
  sourceNode?: RichTextNode;
}

export interface EditorTableBlockData {
  /** 表格列数（所有行 cell 数量的最大值）。 */
  colCount: number;
  /**
   * 派生自 sourceNode.children 的二维视图，仅编辑层使用。
   * serializer 不读它（直接输出 sourceNode）。
   */
  rows: EditorTableRow[];
  sourceNode: RichTextNode;
  /** CSS 宽度值，如 '100%'、'600px'。后端默认 '100%'。 */
  width?: string;
}

export type EditorTableBlock = EditorBlock<EditorTableBlockData> & {
  widgetKey: 'table';
};
