/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Preserve opaque widget nodes with direct decode/encode functions.
 */
import type { RteBusinessWidgetData } from "../../editor/runtime";
import type { RichTextNode } from "../../editor/types";

export const decodeSourceNode = (
  sourceNode: RichTextNode,
): RteBusinessWidgetData => ({ sourceNode });
export const encodeSourceNode = (data: RteBusinessWidgetData): RichTextNode =>
  data.sourceNode;
