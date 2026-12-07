/**
 * @author 黄斌杰
 * @date 2026-10-29
 * @description Project registered widget data through its existing decode/encode contract.
 */
import type { RichTextNode } from '../../types';
import { generateId } from '../../utils/random';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import type { InlineWidgetData, WidgetDecodeContext } from '../registry/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from './constants';
import { isNativeInlineNode } from './inlineTextNodes';
import type { EditorTextRun, EditorTextStyle } from './types';

export function createWidgetDecodeContext(
  node: RichTextNode,
  registry?: WidgetRegistry,
): WidgetDecodeContext {
  return {
    parentNode: node,
    decode: (child, parent = node, link, containers) =>
      decodeInlineText(child, registry, parent, link, containers),
  };
}

/** Standard text/children projection for an inline definition without a custom decoder. */
export function decodeDefaultInlineWidget(
  node: RichTextNode,
  context: WidgetDecodeContext,
): InlineWidgetData {
  let runs: EditorTextRun[] = [];
  if (node.children?.length) {
    runs = node.children.flatMap(child =>
      context.decode(
        child,
        context.parentNode,
        context.link,
        context.containers,
      ),
    );
  } else if (typeof node.text === 'string') {
    runs = [
      {
        text: node.text,
        style: { ...(context.style ?? DEFAULT_EDITOR_TEXT_STYLE) },
        link: context.link,
        inlineContainers: context.containers,
      },
    ];
  }
  return { sourceNode: node, runs };
}

export function decodeInlineText(
  node: RichTextNode,
  registry?: WidgetRegistry,
  parentNode: RichTextNode = node,
  link?: WidgetDecodeContext['link'],
  containers?: WidgetDecodeContext['containers'],
  style?: EditorTextStyle,
): EditorTextRun[] {
  const context: WidgetDecodeContext = {
    parentNode,
    style,
    link,
    containers,
    decode: (
      child,
      parent = parentNode,
      activeLink = link,
      wrappers = containers,
    ) => decodeInlineText(child, registry, parent, activeLink, wrappers, style),
  };
  const definition = registry?.getByWireType<InlineWidgetData>(
    node.type ?? '',
    node,
  );
  const inline = isNativeInlineNode(node, registry);
  if (!definition || (!inline && !definition.textBlocks))
    return decodeDefaultInlineWidget(node, context).runs;
  const { runs } = definition.decode(node, context);
  if (!inline) return runs;
  const key = generateId();
  return runs.map(decoded => {
    const run =
      decoded.link === undefined && link
        ? { ...decoded, link: { ...link, text: decoded.text } }
        : decoded;
    if (run.inlineContainers?.some(wrapper => wrapper.sourceNode === node))
      return run;
    const inherited = containers?.length ?? 0;
    const wrappers = run.inlineContainers ?? containers ?? [];
    return {
      ...run,
      inlineContainers: [
        ...wrappers.slice(0, inherited),
        { key, sourceNode: node },
        ...wrappers.slice(inherited),
      ],
    };
  });
}
