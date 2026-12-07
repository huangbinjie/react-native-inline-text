/**
 * @author 黄斌杰
 * @date 2026-11-20
 * @description Read stored lengths and normalize final editor bounds.
 */
import { firstFiniteNumber, parseLength } from '../../utils/common';
import type {
  WidgetResize,
  WidgetResizeSize,
  WidgetResizeValue,
} from './types';

/** Resolve a stored length in points. A percentage uses the supplied basis. */
export function resolveResizeLength(
  value: string | number | undefined,
  basis?: number,
): number | undefined {
  const length = typeof value === 'string' ? value.trim() : value;
  const numeric = firstFiniteNumber(length);
  if (numeric === undefined || numeric <= 0) return;
  if (typeof length !== 'string') return numeric;
  if (length.endsWith('%'))
    return basis === undefined ? undefined : (basis * numeric) / 100;
  return length.toLowerCase().endsWith('rem') ? parseLength(length) : numeric;
}

function toResizeValue(points: number, basis?: number): WidgetResizeValue {
  return basis === undefined ? points : `${(points / basis) * 100}%`;
}

export function applyWidgetResize<TData>(
  resize: WidgetResize<TData>,
  data: TData,
  size: WidgetResizeSize,
  contentWidth: number,
) {
  const basis: Partial<WidgetResizeSize> = resize.getSizeBasis
    ? resize.getSizeBasis(data, contentWidth)
    : { width: contentWidth };
  return resize.applySize(data, {
    width: toResizeValue(size.width, basis.width),
    height: toResizeValue(size.height, basis.height),
  });
}
