/**
 * 回归测试：heading 块「行中按 Enter」split 后两个段落都保留 h1 形态。
 *
 * 早期实现走「行内换行（soft break）」：保持单 block，caret 位置插入 `\n`，
 * 序列化器 `splitRunsIntoLines` 把 `\n` 当段落分隔器 → 保存的 bodyJson 输出两个
 * `<h1>Dd</h1>` / `<h1>ffff</h1>` 节点，丢失 inline-break 语义；同时 iOS 原生
 * `paragraphRangeForRange:` 把 `\n` 当 paragraph 边界，`HeadingStyleBase remove:`
 * 把第二段 heading attribute 也剥掉，视觉回落 body 14px。
 *
 * 修复后任何位置（含行中）按 Enter 都改为 split：before/after 两个独立段落，
 * `splitTextBlockAtSelection` 内 `...block` 让 afterBlock 自动继承 heading/sourceNode。
 *
 * 本测试覆盖 split 路径的关键断言：
 * 1. `splitTextBlockAtSelection` 返回的 beforeBlock / afterBlock 都带原 heading；
 * 2. 直接用 afterBlock 而不是「默认 paragraph」序列化，bodyJson 仍是两个 h1。
 */
import type { EditorTextSelectionRange } from 'react-native-block-editor/editor/edit/types';
import {
  buildEditorBodyJson,
  splitTextBlockAtSelection,
} from 'react-native-block-editor/editor/edit/utils';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';

import { createEditorWidgetRegistry } from '../../../jest/rteRegistry';

function makeHeadingBlock(
  text: string,
  heading: 'h1' | 'h2' | 'h4',
): EditorTextBlock {
  const blocks = createEditorBlocksFromBodyJson(
    JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'heading',
            tag: heading,
            style: 'text-align: left;',
            children: [
              {
                type: 'extended-text',
                format: 1,
                text,
                style:
                  'font-size: 30px; line-height: 42px; font-weight: 700; font-style: normal',
              },
            ],
          },
        ],
      },
    }),
    null,
    createEditorWidgetRegistry(),
  );

  const first = blocks[0];
  if (!first || first.widgetKey !== 'text') {
    throw new Error('expected text block');
  }
  return first as EditorTextBlock;
}

describe('heading 行中 split：afterBlock 继承 heading', () => {
  it('split at caret=2 → before=Dd / after=ffff，两段都仍是 h1', () => {
    const block = makeHeadingBlock('Ddffff', 'h1');
    const caret: EditorTextSelectionRange = { start: 2, end: 2 };
    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    expect(
      (beforeBlock?.data as EditorTextBlock['data'] | undefined)?.heading,
    ).toBe('h1');
    expect(beforeBlock?.data.text).toBe('Dd');

    expect(
      (afterBlock?.data as EditorTextBlock['data'] | undefined)?.heading,
    ).toBe('h1');
    expect(afterBlock?.data.text).toBe('ffff');
  });

  it('afterBlock 序列化为独立 h1 段落（不再回落 body 字号）', () => {
    const block = makeHeadingBlock('Ddffff', 'h1');
    const caret: EditorTextSelectionRange = { start: 2, end: 2 };
    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // 模拟 handleEnterKeySplitBlock：原块替换为 [before, after] 两个段落，
    // afterBlock 直接继承原 heading（不再走 buildDefaultAfterBlock 回落）。
    const beforeEffective = beforeBlock ?? block;
    const afterEffective = afterBlock ?? {
      ...block,
      data: { ...block.data, runs: [], text: '', heading: 'h1' as const },
    };

    const bodyJson = buildEditorBodyJson(
      [beforeEffective, afterEffective],
      createEditorWidgetRegistry(),
    );
    const parsed = JSON.parse(bodyJson);
    const paragraphs = parsed.root.children;

    expect(paragraphs).toHaveLength(2);

    // 两段都是 h1 heading 形态
    expect(paragraphs[0].tag).toBe('h1');
    expect(paragraphs[0].type).toBe('heading');
    expect(paragraphs[1].tag).toBe('h1');
    expect(paragraphs[1].type).toBe('heading');

    // 拆分前显式保存的字号和粗细在两段都保留。
    expect(paragraphs[0].children[0].style).toContain('font-size: 30px');
    expect(paragraphs[1].children[0].style).toContain('font-size: 30px');
    expect(paragraphs[0].children[0].style).toContain('font-weight: 700');
    expect(paragraphs[1].children[0].style).toContain('font-weight: 700');
  });

  it('h2 同样适用：after 继承 h2，不再回落默认 body', () => {
    const block = makeHeadingBlock('abc', 'h2');
    const caret: EditorTextSelectionRange = { start: 1, end: 1 };
    const { afterBlock } = splitTextBlockAtSelection(block, caret);

    expect(
      (afterBlock?.data as EditorTextBlock['data'] | undefined)?.heading,
    ).toBe('h2');
    expect(afterBlock?.data.text).toBe('bc');
  });
});
