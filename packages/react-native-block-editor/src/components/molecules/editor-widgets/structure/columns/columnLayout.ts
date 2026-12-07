/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Columns wire template ratios for edit and view layout.
 */
import type { RichTextNode } from '../../../editor/types';

export type GetFilledColumnIndexes = (
  columns: readonly RichTextNode[],
) => readonly number[];

export function parseTemplateColumns(
  templateColumns: string | null | undefined,
  itemCount: number,
) {
  const parts = templateColumns?.split(/\s+/).filter(Boolean) ?? [];

  if (parts.length === 0) {
    return Array.from({ length: itemCount }, () => 1);
  }

  return Array.from({ length: itemCount }, (_, index) => {
    const candidate = parts[index] ?? parts[parts.length - 1] ?? '1fr';
    const parsed = Number.parseFloat(candidate.replace('fr', ''));

    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  });
}
