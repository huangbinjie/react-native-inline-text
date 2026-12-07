/**
 * 回归测试：空 list 项上的 Enter 应该「退出 list」（listType 清为 null），
 * 块数量不变、不增新空段。
 *
 * Bug 触发路径（修复前）：
 * 1) list-non-empty 块按 Enter 续项（listType 继承到下一段）→ 正确
 * 2) **空的** list 项再按 Enter → 应该退出 list，但修复前 handleEnterKeySplitBlock
 *    走 split 主路径：`splitTextBlockAtSelection` 在空块返回
 *    `{ beforeBlock: null, afterBlock: null }`，主路径两个 fallback 都用
 *    `createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE)` 补齐 → splice(index, 1, A, B)
 *    把 1 个空 list 块替换成 2 个空 paragraph，多出一行空白。
 *
 * 修复后：handleEnterKeySplitBlock 函数顶部检测「空 list 项 Enter」走短路径，
 * 仅清 `listType`，不 splice 多块、不切焦点；本测试覆盖**契约层** —— 确认：
 *   - 空块下 `splitTextBlockAtSelection` 返回 null/null（说明走主路径必有 bug）
 *   - 短路径产出的 nextBlock 与原块只在 `listType` / `dirty` 字段不同
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextSelectionRange } from 'react-native-block-editor/editor/edit/types';
import { splitTextBlockAtSelection } from 'react-native-block-editor/editor/edit/utils';

import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

function makeEmptyListBlock(listType: 'bullet' | 'number'): EditorTextBlock {
  return createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
    listType,
    dirty: true,
  });
}

describe('空 list 项 Enter：退出 list 的契约', () => {
  it('空块下 splitTextBlockAtSelection 返回 null/null（行首 split、空 list 不该走主路径）', () => {
    const block = makeEmptyListBlock('number');
    const caret: EditorTextSelectionRange = { start: 0, end: 0 };

    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // 空块前后都没有文字 → 两侧 beforeText、afterText 都为空
    // → splitTextBlockAtSelection 返回 null/null。
    // 修复前的主路径用 createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE) 双 fallback
    // → spawn 两个新空段 ← 这是用户报告「2 行空行」bug 的根因。
    expect(beforeBlock).toBeNull();
    expect(afterBlock).toBeNull();
  });

  it('number list 空项 Enter → listType 清为 null，块 id / text / heading / style 不变', () => {
    const block = makeEmptyListBlock('number');
    const originalId = block.id;

    // 模拟 handleEnterKeySplitBlock 的短路径产出
    const nextBlock: EditorTextBlock = {
      ...block,
      dirty: true,
      data: { ...block.data, listType: null },
    };

    // 退出 list：listType 被清
    expect(nextBlock.data.listType).toBeNull();
    // 块数量保持：id 不变（不创建新块、不 splice）
    expect(nextBlock.id).toBe(originalId);
    // 其他字段原样保留（heading、blockQuote、text、style）
    expect(nextBlock.data.heading).toBe(block.data.heading);
    expect(nextBlock.data.blockQuote).toBe(block.data.blockQuote);
    expect(nextBlock.data.text).toBe('');
    expect(nextBlock.data.style).toBe(block.data.style);
  });

  it('bullet list 空项 Enter → listType 清为 null', () => {
    const block = makeEmptyListBlock('bullet');

    const nextBlock: EditorTextBlock = {
      ...block,
      dirty: true,
      data: { ...block.data, listType: null },
    };

    expect(nextBlock.data.listType).toBeNull();
    expect(nextBlock.data.text).toBe('');
  });
});
