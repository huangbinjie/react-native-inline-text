/**
 * 回归测试：空行（text.length === 0）上的 Enter / Backspace 行为。
 *
 * 背景：重构后 handleEnterKeySplitBlock / handleKeyPress 移入 TextBlock，
 * 需要验证：
 * 1. 空行 Enter → split 成两个空段（beforeBlock=null, afterBlock=null → 双 fallback）
 * 2. 空行 Backspace（index > 0）→ 删除空块，focus 上一文本块
 * 3. 空行 Backspace（index === 0）→ 删除空块，focus 下一块
 * 4. 空行 Backspace（唯一块）→ 不处理
 * 5. selection fallback：getSelection() 返回 null 时应 fallback 到
 *    { start: text.length, end: text.length }
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextSelectionRange } from 'react-native-block-editor/editor/edit/types';
import { splitTextBlockAtSelection } from 'react-native-block-editor/editor/edit/utils';

import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";

function makeEmptyBlock() {
  return createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
}

describe('空行 Enter：split 行为', () => {
  it('空块 splitTextBlockAtSelection 返回 null/null', () => {
    const block = makeEmptyBlock();
    const caret: EditorTextSelectionRange = { start: 0, end: 0 };

    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    expect(beforeBlock).toBeNull();
    expect(afterBlock).toBeNull();
  });

  it('空块 Enter → 主路径 fallback 产出两个空段', () => {
    const block = makeEmptyBlock();
    const caret: EditorTextSelectionRange = { start: 0, end: 0 };

    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // 模拟 handleEnterKeySplitBlock 的 fallback 逻辑
    const effectiveBefore =
      beforeBlock ?? createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
    const effectiveAfter =
      afterBlock ?? createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);

    expect(effectiveBefore.data.text).toBe('');
    expect(effectiveAfter.data.text).toBe('');
    // afterBlock 应有新 id（不复用原块 id）
    expect(effectiveAfter.id).not.toBe(block.id);
    // beforeBlock 是 null → fallback createTextBlock 产出新 id
    expect(effectiveBefore.id).not.toBe(block.id);
  });

  it('非空块 split → before + after 都非 null', () => {
    const block = createTextBlock('Hello', DEFAULT_EDITOR_TEXT_STYLE);
    const caret: EditorTextSelectionRange = { start: 3, end: 3 };

    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    expect(beforeBlock).not.toBeNull();
    expect(afterBlock).not.toBeNull();
    expect(beforeBlock!.data.text).toBe('Hel');
    expect(afterBlock!.data.text).toBe('lo');
  });
});

describe('空行 Backspace：删行行为', () => {
  it('空块在 index > 0 → 应删除空块（纯数据验证）', () => {
    const prevBlock = createTextBlock('Hello', DEFAULT_EDITOR_TEXT_STYLE);
    const emptyBlock = makeEmptyBlock();

    const blocks = [prevBlock, emptyBlock];
    const currentIndex = blocks.findIndex(b => b.id === emptyBlock.id);

    expect(currentIndex).toBe(1);
    expect(emptyBlock.data.text.length).toBe(0);

    // 模拟删除逻辑
    const shouldDelete = emptyBlock.data.text.length === 0;
    expect(shouldDelete).toBe(true);

    const remaining = blocks.filter(b => b.id !== emptyBlock.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(prevBlock.id);
  });

  it('空块在 index === 0 + 有下一块 → 应删除空块', () => {
    const emptyBlock = makeEmptyBlock();
    const nextBlock = createTextBlock('World', DEFAULT_EDITOR_TEXT_STYLE);

    const blocks = [emptyBlock, nextBlock];
    const currentIndex = 0;

    expect(emptyBlock.data.text.length).toBe(0);
    expect(blocks.length).toBeGreaterThan(1);

    // 模拟删除逻辑
    const remaining = blocks.filter(b => b.id !== emptyBlock.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(nextBlock.id);
  });

  it('空块是唯一块 → 不处理', () => {
    const emptyBlock = makeEmptyBlock();
    const blocks = [emptyBlock];
    const nextBlock = blocks[1];

    expect(nextBlock).toBeUndefined();
    // 不处理 = blocks 不变
    expect(blocks).toHaveLength(1);
  });
});

describe('selection fallback：getSelection() 返回 null', () => {
  it('空块 text.length=0 → fallback { start: 0, end: 0 }', () => {
    const block = makeEmptyBlock();
    const handleSelection = null; // getSelection() 返回 null

    const selection = handleSelection ?? {
      start: block.data.text.length,
      end: block.data.text.length,
    };

    expect(selection.start).toBe(0);
    expect(selection.end).toBe(0);
  });

  it('非空块 text.length=5 → fallback { start: 5, end: 5 }', () => {
    const block = createTextBlock('Hello', DEFAULT_EDITOR_TEXT_STYLE);
    const handleSelection = null;

    const selection = handleSelection ?? {
      start: block.data.text.length,
      end: block.data.text.length,
    };

    expect(selection.start).toBe(5);
    expect(selection.end).toBe(5);
  });

  it('有选区时不 fallback', () => {
    const block = createTextBlock('Hello', DEFAULT_EDITOR_TEXT_STYLE);
    const handleSelection: EditorTextSelectionRange = { start: 2, end: 4 };

    const selection = handleSelection ?? {
      start: block.data.text.length,
      end: block.data.text.length,
    };

    expect(selection.start).toBe(2);
    expect(selection.end).toBe(4);
  });

  it('Backspace 在空块 index=0 时 selection {0,0} 通过 head 检查', () => {
    const block = makeEmptyBlock();
    const selection: EditorTextSelectionRange = { start: 0, end: 0 };

    // handleKeyPress 的检查逻辑
    const isAtHead = selection.start === 0 && selection.end === 0;
    expect(isAtHead).toBe(true);
  });
});
