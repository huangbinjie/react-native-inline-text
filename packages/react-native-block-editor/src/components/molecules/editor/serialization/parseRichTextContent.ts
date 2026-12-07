/**
 * parseRichTextContent — 富文本内容解析入口。
 * 自动识别 Katana JSON 或 HTML 格式，转为统一的解析结果。
 */
import { isString } from 'es-toolkit';
import { isArray } from 'es-toolkit/compat';

import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type {
  ParsedRichTextContent,
  RichTextNode,
  RichTextRootNode,
} from '../types';
import { isRecord } from '../utils/common';
import { buildFallbackHtml, plainTextToHtml } from './htmlFallback';

function isRichTextRootNode(value: unknown): value is RichTextRootNode {
  return isRecord(value) && value.type === 'root' && isArray(value.children);
}

function resolveRichTextRoot(value: unknown) {
  if (isRichTextRootNode(value)) {
    return value;
  }

  if (isRecord(value) && isRichTextRootNode(value.root)) {
    return value.root;
  }

  return null;
}

function fallbackToHtmlOrText(
  htmlValue: string | null | undefined,
  plainText: string | null | undefined,
  fallbackText: string,
): ParsedRichTextContent {
  const trimmedHtml = htmlValue?.trim();
  if (trimmedHtml) {
    return { html: trimmedHtml, kind: 'html' };
  }

  return {
    html: plainTextToHtml(plainText || fallbackText),
    kind: 'html',
  };
}

export function parseRichTextContent(
  bodyJson?: string | null,
  plainText?: string | null,
  htmlValue?: string | null,
  registry?: WidgetRegistry,
): ParsedRichTextContent {
  const trimmed = bodyJson?.trim();

  // 空 bodyJson / 纯空白：直接回落到 htmlValue 或 plainText 投影。
  if (!trimmed) {
    return fallbackToHtmlOrText(htmlValue, plainText, '');
  }

  if (trimmed.startsWith('<')) {
    return {
      html: trimmed,
      kind: 'html',
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;

    if (isString(parsed)) {
      if (htmlValue?.trim()) {
        return fallbackToHtmlOrText(htmlValue, plainText, parsed);
      }

      return {
        html: parsed.trim().startsWith('<')
          ? parsed
          : plainTextToHtml(parsed || plainText),
        kind: 'html',
      };
    }

    const richTextRoot = resolveRichTextRoot(parsed);

    if (richTextRoot) {
      return {
        kind: 'katana',
        root: {
          ...richTextRoot,
          children: richTextRoot.children.filter(isRecord) as RichTextNode[],
        },
      };
    }

    // Web reference: katana-web/apps/web-common/components-ui/template/components/
    // LexicalPostViewer.tsx + lexical/state/utils/getJsonState.tsx. The web viewer
    // rejects a non-root/invalid RTE JSON when htmlValue is available and renders
    // the legacy HTML instead.
    if (htmlValue?.trim()) {
      return fallbackToHtmlOrText(htmlValue, plainText, trimmed);
    }

    return {
      html: buildFallbackHtml(parsed, plainText, registry),
      kind: 'html',
    };
  } catch {
    return fallbackToHtmlOrText(htmlValue, plainText, trimmed);
  }
}
