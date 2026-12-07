/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node-set paste HTML adapter.
 */
/**
 * paste/tokenizer — HTML 字符串 → Token[] + 属性提取工具函数。
 */
import type { EditorTextHeadingTag } from "../types";

import type { Token } from './types';

// ---------------------------------------------------------------------------
// HTML entity 解码
// ---------------------------------------------------------------------------

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&apos;': "'",
  '&gt;': '>',
  '&lt;': '<',
  '&nbsp;': ' ',
  '&quot;': '"',
};

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&[a-z]+;|&#\d+;|&#x[\da-f]+;/gi, match => {
    if (HTML_ENTITY_MAP[match]) {
      return HTML_ENTITY_MAP[match];
    }

    // numeric entity
    const numericMatch = match.match(/^&#(\d+);$/i);
    if (numericMatch) {
      return String.fromCodePoint(Number(numericMatch[1]));
    }

    const hexMatch = match.match(/^&#x([\da-f]+);$/i);
    if (hexMatch) {
      return String.fromCodePoint(parseInt(hexMatch[1], 16));
    }

    return match;
  });
}

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

/**
 * 把 HTML 字符串切成 token 列表：开/闭标签或纯文本。
 *
 * 实现上用单个正则交替 + `exec`，比 split 更稳（保留顺序、不丢空文本）。
 */
export function tokenizeHtml(html: string): Token[] {
  const tokens: Token[] = [];
  const regex = /<[^>]+>|[^<]+/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    const piece = match[0];

    if (piece.startsWith('<')) {
      const closing = piece.startsWith('</');
      const name = piece
        .replace(/^<\/?\s*/, '')
        .replace(/\/?\s*>$/, '')
        .replace(/\s.*$/s, '')
        .trim()
        .toLowerCase();
      const attrs = piece
        .replace(/^<\/?\s*/, '')
        .replace(/\/?\s*>$/, '')
        .slice(name.length)
        .trim();
      tokens.push({ kind: 'tag', raw: piece, closing, name, attrs });
    } else {
      tokens.push({ kind: 'text', raw: piece });
    }
  }

  return tokens;
}

// ---------------------------------------------------------------------------
// 属性提取
// ---------------------------------------------------------------------------

/** 从标签 attributes 字符串中提取指定 attribute 值。 */
export function extractAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(['"])([^'"]*)\\1`, 'i');
  const match = attrs.match(re);
  return match?.[2];
}

/** 从 style 属性提取指定 CSS 属性值。 */
export function extractStyleValue(
  attrs: string,
  property: string,
): string | undefined {
  const styleStr = extractAttr(attrs, 'style');
  if (!styleStr) {
    return undefined;
  }

  const re = new RegExp(`\\b${property}\\s*:\\s*([^;]+)`, 'i');
  return re.exec(styleStr)?.[1]?.trim();
}

export function extractHref(attrs: string): string {
  return extractAttr(attrs, 'href') ?? '';
}

export function isHeadingTag(name: string): name is EditorTextHeadingTag {
  return (
    name === 'h1' ||
    name === 'h2' ||
    name === 'h3' ||
    name === 'h4' ||
    name === 'h5' ||
    name === 'h6'
  );
}
