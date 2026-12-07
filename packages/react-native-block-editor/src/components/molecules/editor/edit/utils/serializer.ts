/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Generic document assembly and Registry encoding; text wire rules are external.
 */
import { encodeBlock } from '../../core/registry/WidgetRegistry';
import type { WidgetRegistry } from '../../core/registry/WidgetRegistry';
import type { RichTextNode, RichTextRootNode } from '../../types';
import { isSourceNodeBlock } from '../../utils/sourceNodeBlock';
import type { EditorBlock, EditorTextBlock } from '../types';

// ---------------------------------------------------------------------------
// 公开 API
// ---------------------------------------------------------------------------

/** Text wire 规则在外部 text 模块；未注册时显式报错，不静默降级。 */
function getTextBlockRules(widgetRegistry?: WidgetRegistry) {
  const rules = widgetRegistry?.getByKey('text')?.textBlocks;
  if (!rules)
    throw new Error('Text node rules must be registered before encoding text.');
  return rules;
}

export function buildRichTextNodesFromEditorBlock(
  block: EditorBlock<unknown>,
  widgetRegistry?: WidgetRegistry,
): RichTextNode[] {
  if (block.widgetKey === 'text') {
    return getTextBlockRules(widgetRegistry).encode(
      [block as EditorTextBlock],
      widgetRegistry,
    );
  }
  if (
    widgetRegistry &&
    (widgetRegistry.getByKey(block.widgetKey) || block.widgetKey === 'unknown')
  )
    return [encodeBlock(block, widgetRegistry) as RichTextNode];
  if (isSourceNodeBlock(block)) return [block.data.sourceNode];
  throw new Error(
    `Widget must be registered before encoding: ${block.widgetKey}`,
  );
}

export function buildEditorBodyJson(
  blocks: EditorBlock<unknown>[],
  widgetRegistry?: WidgetRegistry,
) {
  const children: RichTextNode[] = [];
  let text: EditorTextBlock[] = [];
  const flush = () => {
    if (!text.length) return;
    children.push(
      ...getTextBlockRules(widgetRegistry).encode(text, widgetRegistry),
    );
    text = [];
  };
  for (const block of blocks) {
    if (block.widgetKey === 'text') text.push(block as EditorTextBlock);
    else {
      flush();
      children.push(
        ...buildRichTextNodesFromEditorBlock(block, widgetRegistry),
      );
    }
  }
  flush();
  const root: RichTextRootNode = { children, type: 'root' };
  return JSON.stringify({ root });
}
