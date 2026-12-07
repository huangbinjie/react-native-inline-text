/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Document boundary parsing and Registry dispatch; node rules are injected.
 */
import { dropRightWhile } from 'es-toolkit';

import { WidgetRegistry, decodeBlock } from '../core/registry/WidgetRegistry';
import { decodeInlineText } from '../core/text/inlineTextCodec';
import { isNativeInlineNode } from '../core/text/inlineTextNodes';
import type { EditorBlock, EditorTextBlock } from '../edit/types';
import { createTextBlock } from '../edit/utils/builder';
import type { RichTextNode } from '../types';
import { parseRichTextContent } from './parseRichTextContent';

function htmlToPlainText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
export function convertNodeToEditorBlocks(
  node: RichTextNode,
  widgetRegistry = new WidgetRegistry(),
): EditorBlock[] {
  const definition = widgetRegistry.getByWireType(node.type ?? '', node);
  if (isNativeInlineNode(node, widgetRegistry)) {
    const runs = decodeInlineText(node, widgetRegistry);
    return [
      createTextBlock(runs.map(run => run.text).join(''), undefined, { runs }),
    ];
  }
  if (definition?.textBlocks)
    return definition.textBlocks.decode(node, widgetRegistry);
  return [decodeBlock(node, widgetRegistry)];
}

export function createEditorBlocksFromBodyJson(
  bodyJson?: string | null,
  plainText?: string | null,
  widgetRegistry = new WidgetRegistry(),
) {
  try {
    const parsed = parseRichTextContent(
      bodyJson,
      plainText,
      undefined,
      widgetRegistry,
    );

    if (parsed.kind === 'katana') {
      const blocks = parsed.root.children.flatMap(node =>
        convertNodeToEditorBlocks(node, widgetRegistry),
      );
      const contentBlocks = dropRightWhile(
        blocks,
        block =>
          block.widgetKey === 'text' &&
          (widgetRegistry
            .getByKey('text')
            ?.textBlocks?.isEmptyPlaceholder?.(block as EditorTextBlock) ??
            false),
      );

      return contentBlocks.length
        ? contentBlocks
        : [createTextBlock(plainText ?? '')];
    }

    const text = htmlToPlainText(parsed.html || plainText || '');

    return [createTextBlock(text)];
  } catch (error) {
    // bodyJson is remote input. Any unexpected legacy node or built-in decoder
    // failure must still leave the editor with a usable plain-text block.
    console.warn(
      '[EditorDeserializer] Failed to decode bodyJson; using a safe text block.',
      error,
    );
    return [createTextBlock(plainText ?? '')];
  }
}
