/**
 * serialization/serialize — 序列化管道：EditorBlock[] → bodyJson。
 * 将编辑器内部 block 数组转回 Katana JSON 字符串。
 */
import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type { EditorBlock } from '../edit/types';
import { buildEditorBodyJson } from '../edit/utils';

/** 序列化：EditorBlock[] → bodyJson (string) */
export function buildBodyJsonFromEditorBlocks(
  blocks: EditorBlock<unknown>[],
  widgetRegistry?: WidgetRegistry,
) {
  return buildEditorBodyJson(blocks, widgetRegistry);
}
