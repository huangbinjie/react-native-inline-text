/**
 * 回归测试：heading 块「行末按 Enter 出空段」afterBlock 必须**退回 paragraph**
 *（heading=null），不再继承原 heading。
 *
 * 用户期望（产品语义）：
 * - title 行（h1）末尾按 Enter 开新行 → 新段是普通 paragraph，允许用户从这里开始
 *   写正文；不应该继续留在 h1 档次让用户还得手动改。
 * - 反之「行中 split」（caret 在文字之间，两段都非空）→ 两段都继承原 heading，
 *   方便用户继续切同档次标题（这块由 heading-inline-split.test.ts 覆盖）。
 *
 * 实现机制（handleEnterKeySplitBlock）：
 * - 行末 / 行首 split 时 splitTextBlockAtSelection 返回的 afterBlock 或
 *   beforeBlock 为 null → 用 `createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE)`
 *   补齐（**不能用 currentBlock.style**：h1 反序列化后 block.style.fontSize=24 /
 *   bold=true，会让 native input 外层 RN style 仍是 24/粗体 → placeholder + caret +
 *   首字符都跟 h1 字号走、第二个字符才被 native paragraph style 重 layout 回 14）。
 *   `createTextBlock` 不传 heading 默认 `heading: null`（paragraph）；
 * - 行中 split 时两段都非 null → 各自保留 splitTextBlockAtSelection 沿用的
 *   heading（`...block` 复制原 heading，inline style 也跟着文字走、不需要重置）。
 *
 * 本测试覆盖**两种 split 路径下 createTextBlock 退回 paragraph 的行为**，
 * 包括 heading=null + fontSize=14 + bold=false 的完整字号归零。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextSelectionRange } from 'react-native-block-editor/editor/edit/types';
import {
  buildEditorBodyJson,
  splitTextBlockAtSelection,
} from 'react-native-block-editor/editor/edit/utils';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';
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

describe('heading 行末 / 行首 split：afterBlock 空段退回 paragraph', () => {
  it('行末 split：beforeBlock=整块（h1）, afterBlock=null → effectiveAfterBlock 退回 paragraph', () => {
    const block = makeHeadingBlock('Title', 'h1');
    // caret 在末尾
    const caret: EditorTextSelectionRange = {
      start: block.data.text.length,
      end: block.data.text.length,
    };
    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // beforeBlock 是原块整体，继承 h1
    expect(
      (beforeBlock?.data as EditorTextBlock['data'] | undefined)?.heading,
    ).toBe('h1');
    expect(beforeBlock?.data.text).toBe('Title');

    // 行末 split → afterBlock 为 null（caret 后没文字）
    expect(afterBlock).toBeNull();

    // effectiveAfterBlock：handleEnterKeySplitBlock 会用 createTextBlock('',
    // DEFAULT_EDITOR_TEXT_STYLE) 补齐 —— 不能用 block.style（24/bold），否则外层
    //   RN style 仍是 h1 字号 → placeholder + caret + 首字符都是粗体 24，第二个字符
    //   才被 native paragraph style 重 layout 回 14。
    const effectiveAfterBlock = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
    expect(effectiveAfterBlock.data.heading).toBeNull();
    expect(effectiveAfterBlock.data.text).toBe('');
    // 14/22.4 非粗 —— 与当前 native 编辑态默认 paragraph 一致
    expect(effectiveAfterBlock.data.style.fontSize).toBe(14);
    expect(effectiveAfterBlock.data.style.bold).toBe(false);
    expect(effectiveAfterBlock.data.style.lineHeight).toBe(22.4);
  });

  it('行末 split 后序列化为 [h1, paragraph]，新段不继承 h1', () => {
    const block = makeHeadingBlock('Title', 'h1');
    const caret: EditorTextSelectionRange = {
      start: block.data.text.length,
      end: block.data.text.length,
    };
    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // 模拟 handleEnterKeySplitBlock 的 effective 块构造
    const effectiveBefore = beforeBlock!;
    const effectiveAfter =
      afterBlock ?? createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);

    expect((effectiveBefore.data as EditorTextBlock['data']).heading).toBe(
      'h1',
    );
    expect((effectiveAfter.data as EditorTextBlock['data']).heading).toBeNull();
    // 新段 inline style 必须也归零（不再继承原 h1 block.style 的 24/bold）
    expect(effectiveAfter.data.style.fontSize).toBe(14);
    expect(effectiveAfter.data.style.bold).toBe(false);

    const bodyJson = buildEditorBodyJson(
      [effectiveBefore, effectiveAfter],
      createEditorWidgetRegistry(),
    );
    const parsed = JSON.parse(bodyJson);
    const paragraphs = parsed.root.children;

    expect(paragraphs).toHaveLength(2);
    // 第一段：h1
    expect(paragraphs[0].type).toBe('heading');
    expect(paragraphs[0].tag).toBe('h1');
    // 第二段：普通 paragraph（不再继承 h1，序列化器会加 katana- 前缀）
    expect(paragraphs[1].type).toMatch(/paragraph$/);
    expect(paragraphs[1].tag).toBeUndefined();
  });

  it('行首 split：beforeBlock=null → effectiveBeforeBlock 退回 paragraph', () => {
    const block = makeHeadingBlock('Title', 'h2');
    // caret 在开头
    const caret: EditorTextSelectionRange = { start: 0, end: 0 };
    const { beforeBlock, afterBlock } = splitTextBlockAtSelection(block, caret);

    // 行首 split → beforeBlock 为 null
    expect(beforeBlock).toBeNull();

    // afterBlock 是原块整体下移，继承 h2
    expect(
      (afterBlock?.data as EditorTextBlock['data'] | undefined)?.heading,
    ).toBe('h2');
    expect(afterBlock?.data.text).toBe('Title');

    // effectiveBeforeBlock：createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE)
    // 退回 paragraph（heading=null + 14/22.4 非粗）
    const effectiveBeforeBlock = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE);
    expect(effectiveBeforeBlock.data.heading).toBeNull();
    expect(effectiveBeforeBlock.data.style.fontSize).toBe(14);
    expect(effectiveBeforeBlock.data.style.bold).toBe(false);
  });
});
