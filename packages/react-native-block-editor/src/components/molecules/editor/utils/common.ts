/**
 * editor/utils/common — 编辑器通用工具函数。
 *
 * 被 view、edit、serialization 三层共用。
 * Source-of-truth 在此文件。
 */
import { isNumber, isString } from 'es-toolkit';
import { isArray, isObject } from 'es-toolkit/compat';
import type { DimensionValue } from 'react-native';

import { REM_IN_PX } from '../constants';

export function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return isObject(value) && !isArray(value);
}

export function firstNonEmptyString(...values: unknown[]) {
  for (const value of values) {
    if (isString(value) && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

export function firstFiniteNumber(...values: unknown[]) {
  for (const value of values) {
    if (isNumber(value) && Number.isFinite(value)) {
      return value;
    }

    if (isString(value)) {
      const parsed = Number.parseFloat(value);

      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return undefined;
}

export function sanitizeUrl(url: string) {
  if (/^(https?:|mailto:|tel:)/i.test(url)) {
    return url;
  }

  return '#';
}

export function parseLength(value?: string | null) {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (!normalized || normalized === 'normal' || normalized === 'auto') {
    return undefined;
  }

  if (normalized.endsWith('%')) {
    return undefined;
  }

  const numeric = Number.parseFloat(normalized);

  if (!Number.isFinite(numeric)) {
    return undefined;
  }

  if (normalized.endsWith('rem')) {
    return Math.round(numeric * REM_IN_PX * 100) / 100;
  }

  return Math.round(numeric * 100) / 100;
}

export function resolveCssDimension(
  value: unknown,
  fallback: DimensionValue,
): DimensionValue {
  if (typeof value === 'number' && Number.isFinite(value))
    return Math.max(0, value);
  if (typeof value !== 'string') return fallback;
  const dimension = value.trim();
  if (dimension === 'auto') return 'auto';
  if (/^\d+(\.\d+)?%$/.test(dimension)) return dimension as `${number}%`;
  if (/^\d+(\.\d+)?(px)?$/.test(dimension)) return Number.parseFloat(dimension);
  return fallback;
}

export function resolveDimensionValue(
  value?: string | number | null,
): DimensionValue | undefined {
  if (isNumber(value) && Number.isFinite(value)) {
    return value;
  }

  if (isString(value) && value.trim()) {
    return value as DimensionValue;
  }

  return undefined;
}
