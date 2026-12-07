/**
 * @author 黄斌杰
 * @date 2026-10-29
 * @description Link-owned run conversion, wire encoding and HTML export.
 */
import { isString } from 'es-toolkit';

import type {
  InlineWidgetData,
  WidgetDecodeContext,
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from '../../../editor/core/registry/types';
import type { EditorTextRun } from '../../../editor/core/text/types';
import type { RichTextNode } from '../../../editor/types';
import { generateId } from '../../../editor/utils/random';
import { mergeInlineContextNode } from '../../../editor/utils/textStyles';

export function isPlainLinkNode(node: RichTextNode): boolean {
  return (
    (node.type === 'link' || node.type === 'autolink') &&
    !node.action &&
    !node.bookmarkId &&
    // Legacy documents can carry a non-URL target alongside a stale URL.
    (node.type === 'autolink' || (!node.eventId && !node.form && !node.formId))
  );
}

/** KAT-12153: url is canonical; href is the deprecated alias still on old posts. */
export function readLinkUrl(node: WidgetRaw, fallback = '') {
  if (isString(node.url)) return node.url;
  if (isString(node.href)) return node.href;
  return fallback;
}

export const linkCodec = {
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => {
    const unlinked = node.type === 'autolink' && Boolean(node.isUnlinked);
    const link = unlinked
      ? null
      : {
          key: generateId(),
          text: '',
          sourceNode: node,
          url: readLinkUrl(node),
        };
    const containers = unlinked
      ? context.containers
      : [...(context.containers ?? []), { key: link!.key, sourceNode: node }];
    const parent = mergeInlineContextNode(context.parentNode, node);
    return {
      sourceNode: node,
      runs: (node.children ?? []).flatMap(child =>
        context.decode(child, parent, link, containers),
      ),
    };
  },
  encode: (data: InlineWidgetData): RichTextNode => {
    const node = data.sourceNode;
    if (node.type !== 'autolink' || node.isUnlinked) return node;
    return { ...node, type: 'link' };
  },
};

/** Apply the native link draft before the generic wrapper engine rebuilds children. */
export function withLinkContainers(runs: EditorTextRun[]): EditorTextRun[] {
  return runs.map(run => {
    if (!run.link) return run;
    const wrappers = [...(run.inlineContainers ?? [])];
    const key = run.link.key ?? run.link.url;
    const index = wrappers.findIndex(wrapper => wrapper.key === key);
    const source =
      index >= 0
        ? wrappers[index].sourceNode
        : (run.link.sourceNode ?? { type: 'link' });
    const sourceNode =
      source.type === 'link' || source.type === 'autolink'
        ? linkCodec.encode({
            sourceNode: { ...source, url: run.link.url },
            runs: [run],
          })
        : source;
    if (index >= 0) wrappers[index] = { ...wrappers[index], sourceNode };
    else {
      const leaf = wrappers.at(-1)?.sourceNode;
      const position =
        leaf && !leaf.children?.length ? wrappers.length - 1 : wrappers.length;
      wrappers.splice(position, 0, { key, sourceNode });
    }
    return { ...run, inlineContainers: wrappers };
  });
}

export function serializeLinkHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const url = readLinkUrl(node);
  const children = context.serializeChildren(
    node.children as WidgetRaw[] | undefined,
  );

  if (node.type === 'autolink' && node.isUnlinked) return children;
  return `<a${context.serializeAttribute('href', context.sanitizeUrl(url))}${context.serializeAttribute('target', node.target ?? '_blank')}${context.serializeAttribute('rel', node.rel)}${context.serializeAttribute('title', node.title)}>${children}</a>`;
}
