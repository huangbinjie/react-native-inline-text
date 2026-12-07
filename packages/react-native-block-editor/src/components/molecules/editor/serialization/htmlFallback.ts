/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Plain text HTML projection and injected document fallback dispatch.
 */
import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import { escapeHtml } from '../utils/common';

export function plainTextToHtml(text?: string | null) {
  if (!text) {
    return '';
  }

  return text
    .split(/\n{2,}/)
    .map(block => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function buildFallbackHtml(
  value: unknown,
  plainText?: string | null,
  registry?: WidgetRegistry,
) {
  const convert = registry?.getByKey('text')?.textBlocks?.fallbackHtml;
  return convert ? convert(value, plainText) : plainTextToHtml(plainText);
}
