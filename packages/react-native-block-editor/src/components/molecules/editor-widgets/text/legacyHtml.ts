/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Legacy document and mark adapters for the default text node set.
 */
import { clamp, isString } from 'es-toolkit';
import { isArray } from 'es-toolkit/compat';

import { plainTextToHtml } from '../../editor/serialization/htmlFallback';
import { escapeHtml, isRecord, sanitizeUrl } from '../../editor/utils/common';

// ---------------------------------------------------------------------------
// 通用富文本节点（ProseMirror / Lexical 风格）
// ---------------------------------------------------------------------------

type GenericRichTextMark = {
  attrs?: Record<string, unknown>;
  type?: string;
};

type GenericRichTextNode = {
  attrs?: Record<string, unknown>;
  content?: GenericRichTextNode[];
  marks?: GenericRichTextMark[];
  text?: string;
  type?: string;
};

function renderGenericMarks(content: string, marks?: GenericRichTextMark[]) {
  return (marks ?? []).reduce((html, mark) => {
    switch (mark.type) {
      case 'bold':
      case 'strong':
        return `<strong>${html}</strong>`;
      case 'italic':
      case 'em':
        return `<em>${html}</em>`;
      case 'underline':
        return `<u>${html}</u>`;
      case 'strike':
        return `<s>${html}</s>`;
      case 'code':
        return `<code>${html}</code>`;
      case 'link': {
        const href = isString(mark.attrs?.href) ? mark.attrs.href : '';

        return `<a href="${escapeHtml(sanitizeUrl(href))}">${html}</a>`;
      }
      default:
        return html;
    }
  }, content);
}

function renderGenericChildren(content?: GenericRichTextNode[]) {
  return (content ?? []).map(renderGenericNode).join('');
}

function renderGenericNode(node: GenericRichTextNode): string {
  if (isString(node.text)) {
    return renderGenericMarks(escapeHtml(node.text), node.marks);
  }

  switch (node.type) {
    case 'doc':
      return renderGenericChildren(node.content);
    case 'paragraph': {
      const content = renderGenericChildren(node.content);
      return content ? `<p>${content}</p>` : '<p><br /></p>';
    }
    case 'heading': {
      const level = Number(node.attrs?.level);
      const safeLevel = Number.isFinite(level) ? clamp(level, 1, 6) : 2;
      return `<h${safeLevel}>${renderGenericChildren(node.content)}</h${safeLevel}>`;
    }
    case 'bulletList':
    case 'bullet_list':
      return `<ul>${renderGenericChildren(node.content)}</ul>`;
    case 'orderedList':
    case 'ordered_list':
      return `<ol>${renderGenericChildren(node.content)}</ol>`;
    case 'listItem':
    case 'list_item':
      return `<li>${renderGenericChildren(node.content)}</li>`;
    case 'blockquote':
      return `<blockquote>${renderGenericChildren(node.content)}</blockquote>`;
    case 'hardBreak':
    case 'hard_break':
      return '<br />';
    case 'horizontalRule':
    case 'horizontal_rule':
      return '<hr />';
    case 'image': {
      const src = isString(node.attrs?.src) ? node.attrs.src : '';
      const alt = isString(node.attrs?.alt) ? node.attrs.alt : '';

      return src
        ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" />`
        : '';
    }
    default:
      return renderGenericChildren(node.content);
  }
}

export function buildFallbackHtml(
  parsedValue: GenericRichTextNode | GenericRichTextNode[] | unknown,
  plainText?: string | null,
) {
  if (isArray(parsedValue)) {
    return parsedValue.map(renderGenericNode).join('');
  }

  if (isRecord(parsedValue)) {
    return renderGenericNode(parsedValue as GenericRichTextNode);
  }

  return plainTextToHtml(plainText);
}
