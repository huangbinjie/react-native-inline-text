/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Default text node encoding with adjacent list grouping.
 */
import type { EditorTextBlock } from "./types";

import type { WidgetRegistry } from '../../editor/core/registry/WidgetRegistry';
import type { RichTextNode } from '../../editor/types';
import { buildListTreeRichTextNodes } from './listEncoding';
import {
  buildQuoteRichTextNode,
  buildTextParagraphNodes,
} from './paragraphEncoding';

// ---------------------------------------------------------------------------
// 内部：把单个 text block 序列化为 RichTextNode[]，**只处理 quote（block-level
// 独立节点）**。list 在 buildEditorBodyJson 顶层跨块 grouping 时统一处理,
// 这里只对 quote 与普通段落做兜底。
//
// 单块传入若带 listType，按 fallback 输出普通 paragraph（list split 路径未走
// grouping），下次读回由反序列化重新识别 sourceNode.listType → 仍能 round-trip。
export function serializeSingleTextBlock(
  block: EditorTextBlock,
  registry?: WidgetRegistry,
): RichTextNode[] {
  if (block.data.blockQuote === true) {
    return [buildQuoteRichTextNode(block, registry)];
  }
  return buildTextParagraphNodes(
    {
      ...block,
      data: { ...block.data, listType: null },
    },
    registry,
  );
}

/**
 * 扫描连续相同 listType 的 text block 边界，决定哪些 block 合并为 list 节点，
 * 哪些独立输出（非 list 块或 listType 不连续相同时）。
 *
 * 视为状态机：组内 listType 必须相同 + 不被非 list 块中断；quote/heading/image
 * 等在序列化层视为非 list，永远打断 list run。
 */
export function encodeTextBlocks(
  blocks: EditorTextBlock[],
  registry?: WidgetRegistry,
): RichTextNode[] {
  const result: RichTextNode[] = [];
  let listRun: EditorTextBlock[] = [];

  const flush = () => {
    if (listRun.length > 0) {
      result.push(...buildListTreeRichTextNodes(listRun, registry));
    }
    listRun = [];
  };

  for (const block of blocks) {
    if (block.data.listType != null) {
      // listType 的变化可能只是嵌套层级的类型变化，不能在这里提前 flush；
      // buildListTreeRichTextNodes 会把它挂到正确的父 item 下。
      listRun.push(block);
    } else {
      // 普通文本 / 引用先完成旧 list run，再按当前文本节点编码。
      flush();
      result.push(...serializeSingleTextBlock(block, registry));
    }
  }
  flush();

  return result;
}
