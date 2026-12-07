/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Rebuild inline wrapper trees from native text runs without interpreting their metadata.
 */
import type { RichTextNode } from '../../types';
import type { WidgetRegistry } from '../registry/WidgetRegistry';
import type { InlineWidgetData } from '../registry/types';
import { createWidgetDecodeContext } from './inlineTextCodec';
import { isNativeInlineNode } from './inlineTextNodes';
import type { EditorTextRun } from './types';

export function buildInlineRunNodes(
  runs: readonly EditorTextRun[],
  textNode: (run: EditorTextRun) => RichTextNode,
  containerNode: (source: RichTextNode, run: EditorTextRun) => RichTextNode,
  registry?: WidgetRegistry,
): RichTextNode[] {
  const root: RichTextNode[] = [];
  const projected = new Map<
    RichTextNode,
    { source: RichTextNode; runs: EditorTextRun[] }
  >();
  let stack: { key: string; node: RichTextNode }[] = [];
  for (const run of runs) {
    const wrappers = [...(run.inlineContainers ?? [])];
    const last = wrappers.at(-1);
    const leaf =
      last &&
      typeof last.sourceNode.text === 'string' &&
      !last.sourceNode.children?.length
        ? wrappers.pop()!.sourceNode
        : undefined;
    let common = 0;
    while (
      common < stack.length &&
      common < wrappers.length &&
      stack[common].key === wrappers[common].key
    )
      common++;
    stack = stack.slice(0, common);
    for (const wrapper of wrappers.slice(common)) {
      const source = wrapper.sourceNode;
      const node = containerNode(source, run);
      (stack.at(-1)?.node.children ?? root).push(node);
      stack.push({ key: wrapper.key, node });
      projected.set(node, { source, runs: [] });
    }
    for (const entry of stack) projected.get(entry.node)!.runs.push(run);
    const text = textNode({ ...run, link: null, inlineContainers: undefined });
    const node = leaf ? { ...leaf, ...text, type: leaf.type } : text;
    (stack.at(-1)?.node.children ?? root).push(node);
    if (leaf) projected.set(node, { source: leaf, runs: [run] });
  }
  const encode = (node: RichTextNode): RichTextNode => {
    const updated = node.children
      ? { ...node, children: node.children.map(encode) }
      : node;
    const projection = projected.get(node);
    if (
      !projection ||
      !registry ||
      !isNativeInlineNode(projection.source, registry)
    )
      return updated;
    const definition = registry.getByWireType<InlineWidgetData>(
      projection.source.type ?? '',
      projection.source,
    )!;
    return definition.encode({
      ...definition.decode(
        projection.source,
        createWidgetDecodeContext(projection.source, registry),
      ),
      sourceNode: updated,
      runs: projection.runs,
    }) as RichTextNode;
  };
  return root.map(encode);
}
