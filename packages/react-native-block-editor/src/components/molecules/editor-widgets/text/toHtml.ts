/**
 * @author binmax
 * @date 2026-09-07
 * @description HTML export owned by the built-in text/list widget.
 */
import { isNumber, isString } from 'es-toolkit';

import { FORMAT_FLAGS } from "../../editor/constants";
import type {
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from "../../editor/core/registry/types";

function getFormat(node: WidgetRaw) {
  if (isNumber(node.format)) return node.format;
  if (isString(node.format)) {
    const format = Number(node.format);
    return Number.isFinite(format) ? format : 0;
  }
  return 0;
}

function serializeText(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  let content = context.escapeHtml(isString(node.text) ? node.text : '');
  const format = getFormat(node);

  if (format & FORMAT_FLAGS.code) content = `<code>${content}</code>`;
  if (format & FORMAT_FLAGS.bold) content = `<strong>${content}</strong>`;
  if (format & FORMAT_FLAGS.italic) content = `<em>${content}</em>`;
  if (format & FORMAT_FLAGS.underline) content = `<u>${content}</u>`;
  if (format & FORMAT_FLAGS.strikethrough) content = `<s>${content}</s>`;
  if (format & FORMAT_FLAGS.subscript) content = `<sub>${content}</sub>`;
  if (format & FORMAT_FLAGS.superscript) content = `<sup>${content}</sup>`;
  if (format & FORMAT_FLAGS.highlight) content = `<mark>${content}</mark>`;

  if (format & FORMAT_FLAGS.lowercase) {
    content = `<span style="text-transform:lowercase">${content}</span>`;
  } else if (format & FORMAT_FLAGS.uppercase) {
    content = `<span style="text-transform:uppercase">${content}</span>`;
  } else if (format & FORMAT_FLAGS.capitalize) {
    content = `<span style="text-transform:capitalize">${content}</span>`;
  }

  if (node.style) {
    content = `<span${context.serializeStyle(node.style)}>${content}</span>`;
  }

  return content;
}

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function resolveParagraphTag(node: WidgetRaw, type: string): string {
  if (type !== 'heading' && type !== 'extended-heading') {
    return 'p';
  }
  const tag = String(node.tag);
  return HEADING_TAGS.has(tag) ? tag : 'h2';
}

function serializeParagraph(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const type = isString(node.type) ? node.type : '';
  const tag = resolveParagraphTag(node, type);
  const children = context.serializeChildren(
    node.children as WidgetRaw[] | undefined,
  );

  return `<${tag}${context.serializeStyle(node.style)}>${children || '<br />'}</${tag}>`;
}

function serializeList(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const tag = node.tag === 'ol' || node.listType === 'number' ? 'ol' : 'ul';
  const start =
    tag === 'ol' && isNumber(node.start) && node.start > 1
      ? node.start
      : undefined;
  const children = context.serializeChildren(
    node.children as WidgetRaw[] | undefined,
  );

  return `<${tag}${context.serializeAttribute('start', start)}${context.serializeStyle(node.style)}>${children}</${tag}>`;
}

/** Export for paragraph, heading, list and list-item wire nodes. */
export function serializeTextWidgetToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const type = isString(node.type) ? node.type : '';

  if (['extended-text', 'text', 'emoji', 'hashtag'].includes(type)) {
    return serializeText(node, context);
  }
  if (type === 'list') {
    return serializeList(node, context);
  }
  if (type === 'listitem' || type === 'extended-listitem') {
    return `<li${context.serializeStyle(node.style)}>${context.serializeChildren(node.children as WidgetRaw[] | undefined)}</li>`;
  }

  return serializeParagraph(node, context);
}
