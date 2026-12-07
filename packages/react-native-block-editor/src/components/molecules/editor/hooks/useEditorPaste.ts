/**
 * useEditorPaste — 粘贴板 HTML 拦截入口 hook。
 *
 * 接收 native fire 出来的 `onPasteHtml` 事件，调用 `parsePasteHtmlToBlocks`
 * 拆成块后，统一通过 `insertBlocks` 在当前 selection 处一次原子插入。
 *
 * ## 设计取舍（2026-08-04）
 *
 * 原方案曾考虑两种路径：
 * - path A：纯 inline 白名单 → 调 native 命令 `replaceTextWithHtml` 让原生
 *   `replaceFromHtml:range:` 直接替换 selection range，caret 行为最优。
 * - path B：跨块内容 → `insertBlocksAtCurrentLocation` 拆块插入。
 *
 * MVP 阶段我们**只走 path B**：
 * - 减少一个 native patch（`replaceTextWithHtml` 命令）
 * - 内联样式（BIUS / color / fontSize / link）依然由 parser 还原到 text block 的 runs 里
 * - 单一块场景也只是「替换当前 selection range 为 N=1 个 text block」，与 super paste 视觉等价
 * - 如果后续发现大段内联粘贴有明显性能/光标跳动问题，再追加 native 命令走 path A
 *
 * ## 错误降级
 *
 * try/catch 包裹整个解析与插入流程：
 * - 解析失败 → 走 fallback plain-text 块，绝不阻塞 paste。
 * - 插入失败 → 不再 fallback（已是二次事故，静默不打搅用户）。
 *
 * ## Phase 标签
 *
 * - Current: MVP — 文字 + image paste。image src 可能是 dataURI/blob/file URI，
 *   插入后作为 dirty=true block 落地，调用方保存前走 prepareSave。
 * - Phase 2: blockquote paste 视觉接入（当前 parser 不直接产出 blockQuote=true）。
 */
import { useMemoizedFn } from 'ahooks';
import type { TextHtmlPaste } from 'react-native-inline-text';

import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type { EditorBlock, EditorTextStyle } from '../edit/types';
import { createTextBlock } from '../edit/utils/builder';

export interface UseEditorPasteOptions {
  widgetRegistry: WidgetRegistry;
  /** 当前正在编辑（focus）的 text block id */
  getActiveEditingBlockId: () => string | null;

  /**
   * 一次原子插入多块（在当前编辑块 selection 处 split + 插入）。
   *
   * 通常就是 RichTextEditor 内部的 `insertBlocksAtCurrentLocation`。
   */
  insertBlocks: (blocks: EditorBlock<unknown>[]) => void;
}

export interface UseEditorPasteResult {
  /**
   * 接到 native onPasteHtml 事件时调用。
   *
   * `blockId` 为触发 paste 的 text block id（由 EnrichedInput 透传），
   * 与 native range 里的 caret 同步。
   */
  handlePasteHtml: (blockId: string, event: TextHtmlPaste) => void;
}

/**
 * 构造一个 paste handler。
 *
 * 整个流程被 try/catch 包裹，任何异常都 fallback 到纯文本块。
 */
export function useEditorPaste(
  options: UseEditorPasteOptions,
  fallbackStyle: EditorTextStyle,
): UseEditorPasteResult {
  const { getActiveEditingBlockId, insertBlocks, widgetRegistry } = options;
  const rules = widgetRegistry.getByKey('text')?.textBlocks?.paste;

  const handlePasteHtml = useMemoizedFn(
    (blockId: string, event: TextHtmlPaste) => {
      try {
        const rawHtml = event.html;

        if (!rawHtml || !rawHtml.trim()) {
          return; // 空 paste，no-op
        }

        const parsed = rules
          ? rules.parseHtml(rawHtml, fallbackStyle)
          : {
              blocks: [
                createTextBlock(rawHtml, fallbackStyle, { dirty: true }),
              ],
              hasMedia: false,
              isInlineOnly: true,
            };
        if (!parsed.blocks.length) {
          return;
        }

        // 双重确认：触发 paste 的 block 必须是当前 focused text block
        // （理论上 native 不会从非 focused input fire，但加一道防御）
        const activeBlockId = getActiveEditingBlockId();
        if (activeBlockId && activeBlockId !== blockId) {
          return;
        }

        // 统一路径：JS 拆块 + insertBlocksAtCurrentLocation 原子插入
        insertBlocks(parsed.blocks);
      } catch {
        console.warn('[RTE] Rich text paste failed, inserting plain text');
        // fallback：把原始 HTML 解码当 plain text 块插入（保守降级，绝不阻塞 paste）
        try {
          const fallbackBlock = rules
            ? rules.fallbackText(event.html, fallbackStyle)
            : createTextBlock(event.html, fallbackStyle, { dirty: true });
          insertBlocks([fallbackBlock]);
        } catch {
          // 二次事故，彻底放弃
        }
      }
    },
  );

  return { handlePasteHtml };
}
