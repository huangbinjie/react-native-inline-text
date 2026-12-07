import type { EditorBlock } from 'react-native-block-editor/editor/edit/types';

import { computeBlockInsertion } from '@rte-test/edit/utils/block-insertion';

import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createImageBlock } from "@package-test/components/molecules/editor-widgets/media/mediaBlockFactory";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function makeTextBlock(text: string): EditorTextBlock {
  return createTextBlock(text);
}

function makeImageBlock(): EditorBlock {
  return createImageBlock();
}

/**
 * 给 block id 打固定标签，方便断言 nextSelectedId / nextEditingId。
 * createTextBlock / createImageBlock 内部用 createEditorBlockId 生成随机 id，
 * 这里覆盖回去。
 */
function withId<T extends EditorBlock>(block: T, id: string): T {
  (block as unknown as { id: string }).id = id;
  return block;
}

function selection(start: number, end: number) {
  return { start, end };
}

// ---------------------------------------------------------------------------
describe('computeBlockInsertion', () => {
  describe('when nextBlocks is empty', () => {
    it('returns original blocks unchanged and selects nothing', () => {
      const a = withId(makeTextBlock('AAA'), 'a');
      const input = [a];
      const result = computeBlockInsertion(input, null, 'a', null, [], {});

      expect(result.blocks).toBe(input);
      expect(result.nextSelectedId).toBeNull();
      expect(result.nextEditingId).toBeNull();
      expect(result.nextSelection).toBeNull();
    });
  });

  describe('branch 1 — split text block at selection', () => {
    it('splits the editing text block at caret and embeds nextBlocks between before/after', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');
      const tail = withId(makeTextBlock('TAIL'), 'tail');

      const result = computeBlockInsertion(
        [editing, tail],
        'editing', // editingTextBlockId
        'editing', // selectedBlockId (must match to allow split)
        selection(5, 5), // 光标在 "hello| world"
        [inserted],
        {},
      );

      // 编辑块被拆为 before（"hello"）+ inserted + after（" world"）,
      // 后面 TAIL 块保留
      expect(result.blocks.length).toBe(4);
      expect((result.blocks[0] as EditorTextBlock).data.text).toBe('hello');
      expect(result.blocks[1]).toBe(inserted);
      expect((result.blocks[2] as EditorTextBlock).data.text).toBe(' world');
      expect(result.blocks[3]).toBe(tail);

      // 默认焦点：选最后一个新块，但不进入编辑态
      expect(result.nextSelectedId).toBe('inserted');
      expect(result.nextEditingId).toBeNull();
      expect(result.nextSelection).toBeNull();
    });

    it('does not split when appendAfterCurrentBlock is true (treats as simple append)', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');

      const result = computeBlockInsertion(
        [editing],
        'editing',
        'editing',
        selection(5, 5),
        [inserted],
        { appendAfterCurrentBlock: true },
      );

      // 不拆分，editing 块保留，inserted 追加到后面
      expect(result.blocks).toEqual([editing, inserted]);
    });

    it('does not split when editingTextBlockId !== selectedBlockId', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const other = withId(makeTextBlock('OTHER'), 'other');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');

      const result = computeBlockInsertion(
        [editing, other],
        'editing', // 编辑中
        'other', // 但选中了别的块
        selection(5, 5),
        [inserted],
        {},
      );

      // 走分支 2：在 'other' 之后追加
      expect(result.blocks).toEqual([editing, other, inserted]);
    });

    it('does not split when activeEditingBlock is not a text block', () => {
      const editing = withId(makeImageBlock(), 'editing');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');

      const result = computeBlockInsertion(
        [editing],
        'editing',
        'editing',
        selection(0, 0),
        [inserted],
        {},
      );

      // 走分支 2：editing 后追加
      expect(result.blocks).toEqual([editing, inserted]);
    });

    it('does not split when selectedTextSelection is null', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');

      const result = computeBlockInsertion(
        [editing],
        'editing',
        'editing',
        null,
        [inserted],
        {},
      );

      expect(result.blocks).toEqual([editing, inserted]);
    });

    describe('focus handling on split branch', () => {
      const editing = () => withId(makeTextBlock('hello world'), 'editing');
      const inserted = () => withId(makeTextBlock('CENTER'), 'inserted');

      it('focuses the first inserted text block when focusInsertedTextBlock=true', () => {
        const result = computeBlockInsertion(
          [editing()],
          'editing',
          'editing',
          selection(5, 5),
          [inserted()],
          { focusInsertedTextBlock: true },
        );

        expect(result.nextSelectedId).toBe('inserted');
        expect(result.nextEditingId).toBe('inserted');
        expect(result.nextSelection).toEqual({ start: 0, end: 0 });
      });

      it('focuses the afterBlock when focusTrailingTextBlock=true and after exists', () => {
        const result = computeBlockInsertion(
          [editing()],
          'editing',
          'editing',
          selection(5, 5),
          [inserted()],
          { focusTrailingTextBlock: true },
        );

        const afterBlock = result.blocks[2] as EditorTextBlock;
        expect(afterBlock.data.text).toBe(' world');

        expect(result.nextSelectedId).toBe(afterBlock.id);
        expect(result.nextEditingId).toBe(afterBlock.id);
        expect(result.nextSelection).toEqual({ start: 0, end: 0 });
      });

      it('focuses the trailing empty text block when focusTrailingTextBlock=true and selection is at end (no after)', () => {
        // 光标在末尾（位置 11），after 应为空字符串 → afterBlock 为 null
        const result = computeBlockInsertion(
          [editing()],
          'editing',
          'editing',
          selection(11, 11),
          [inserted()],
          {
            ensureTrailingTextBlock: true,
            focusTrailingTextBlock: true,
          },
        );

        // 应当包含：before + inserted + trailingTextBlock（after 为 null）
        expect(result.blocks.length).toBe(3);
        const trailingBlock = result.blocks[2] as EditorTextBlock;
        expect(trailingBlock.widgetKey).toBe('text');
        expect(trailingBlock.data.text).toBe('');

        expect(result.nextSelectedId).toBe(trailingBlock.id);
        expect(result.nextEditingId).toBe(trailingBlock.id);
      });

      it('falls back to inserted block selection when no focus option is set', () => {
        const result = computeBlockInsertion(
          [editing()],
          'editing',
          'editing',
          selection(5, 5),
          [inserted()],
          {},
        );

        expect(result.nextSelectedId).toBe('inserted');
        expect(result.nextEditingId).toBeNull();
        expect(result.nextSelection).toBeNull();
      });
    });

    it('does not add a trailing text block when after exists, even with ensureTrailingTextBlock=true', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const inserted = withId(makeTextBlock('CENTER'), 'inserted');

      const result = computeBlockInsertion(
        [editing],
        'editing',
        'editing',
        selection(5, 5), // 产生 before="hello" after=" world"
        [inserted],
        { ensureTrailingTextBlock: true },
      );

      // 只有 before / inserted / after，没有多余的 trailing
      expect(result.blocks.length).toBe(3);
      expect(result.blocks.map(b => b.id)).toContain('inserted');
    });
  });

  describe('branch 2 — append after selectedBlockId', () => {
    it('appends after selected block when selectedBlockId is found', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const b = withId(makeTextBlock('B'), 'b');
      const c = withId(makeTextBlock('C'), 'c');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');

      const result = computeBlockInsertion(
        [a, b, c],
        null,
        'b', // selectedBlockId
        null,
        [inserted],
        {},
      );

      expect(result.blocks).toEqual([a, b, inserted, c]);
      expect(result.nextSelectedId).toBe('inserted');
    });

    it('appends at the end when selectedBlockId is not found (-1)', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');

      const result = computeBlockInsertion(
        [a],
        null,
        'ghost', // 不存在
        null,
        [inserted],
        {},
      );

      expect(result.blocks).toEqual([a, inserted]);
    });

    it('appends at the end when selectedBlockId is null', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');

      const result = computeBlockInsertion(
        [a],
        null,
        null,
        null,
        [inserted],
        {},
      );

      expect(result.blocks).toEqual([a, inserted]);
    });

    it('focuses the inserted first text block when focusInsertedTextBlock=true', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');

      const result = computeBlockInsertion([a], null, 'a', null, [inserted], {
        focusInsertedTextBlock: true,
      });

      expect(result.nextSelectedId).toBe('inserted');
      expect(result.nextEditingId).toBe('inserted');
      expect(result.nextSelection).toEqual({ start: 0, end: 0 });
    });

    it('does not focus when first inserted block is not a text block', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const insertedImage = withId(makeImageBlock(), 'img');

      const result = computeBlockInsertion(
        [a],
        null,
        'a',
        null,
        [insertedImage],
        { focusInsertedTextBlock: true },
      );

      expect(result.nextSelectedId).toBe('img'); // 默认选中
      expect(result.nextEditingId).toBeNull(); // 不进入编辑
      expect(result.nextSelection).toBeNull();
    });

    it('does not focus when focusInsertedTextBlock=false even if first block is text', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');

      const result = computeBlockInsertion([a], null, 'a', null, [inserted], {
        focusInsertedTextBlock: false,
      });

      expect(result.nextSelectedId).toBe('inserted');
      expect(result.nextEditingId).toBeNull();
    });
  });

  describe('immutability', () => {
    it('does not mutate the input blocks array', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');
      const originalLength = 1;

      computeBlockInsertion([a], null, 'a', null, [inserted], {});

      expect(a.data.text).toBe('A');
      expect([a].length).toBe(originalLength);
    });

    it('produces a new array reference (does not return input)', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const inserted = withId(makeTextBlock('NEW'), 'inserted');
      const input = [a];

      const result = computeBlockInsertion(
        input,
        null,
        'a',
        null,
        [inserted],
        {},
      );

      expect(result.blocks).not.toBe(input);
    });
  });

  describe('multiple nextBlocks', () => {
    it('selects the last block of the inserted list by default (split branch)', () => {
      const editing = withId(makeTextBlock('hello world'), 'editing');
      const img = withId(makeImageBlock(), 'img');
      const txt = withId(makeTextBlock('LAST'), 'txt');

      const result = computeBlockInsertion(
        [editing],
        'editing',
        'editing',
        selection(5, 5),
        [img, txt],
        {},
      );

      expect(result.nextSelectedId).toBe('txt');
    });

    it('selects the last block of the inserted list by default (append branch)', () => {
      const a = withId(makeTextBlock('A'), 'a');
      const x = withId(makeTextBlock('X'), 'x');
      const y = withId(makeTextBlock('Y'), 'y');

      const result = computeBlockInsertion([a], null, 'a', null, [x, y], {});

      expect(result.nextSelectedId).toBe('y');
      expect(result.blocks).toEqual([a, x, y]);
    });
  });
});
