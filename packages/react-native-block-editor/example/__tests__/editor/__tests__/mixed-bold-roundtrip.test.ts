/**
 * 回归测试：混合粗体文本的反序列化 + toolbar 选区样式。
 *
 * Bug 1（反序列化）：
 *   JSON `{format:1, text:"Hhh"}, {format:0, text:"jjjjj"}` 反序列化后，
 *   段落级 style.bold 不应为 true（否则 inferTextStyleFromInlineNode 的
 *   OR 逻辑会把 inline bold 扩散到同段所有 run，保存时 format 位掩码全段变 1）。
 *
 * Bug 2（toolbar）：
 *   光标在非粗体文本末尾时，toolbar 不应显示 B 为 active。
 *   原因：mount effect 无条件推 {0,0}，导致 toolbar 从 position 0 查到
 *   bold run，B 误亮。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextRun } from 'react-native-block-editor/editor/edit/types';
import {
  createTextRunsFromText,
  getToolbarTextStyleAtSelection,
} from 'react-native-block-editor/editor/edit/utils';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";

// ─── helpers ──────────────────────────────────────────────────────────

const BASE_STYLE = { ...DEFAULT_EDITOR_TEXT_STYLE };

function textBlock(bodyJson: string): EditorTextBlock {
  const blocks = createEditorBlocksFromBodyJson(
    bodyJson,
    null,
    createEditorWidgetRegistry(),
  );
  expect(blocks).toHaveLength(1);
  return blocks[0] as EditorTextBlock;
}

// ─── 反序列化：混合粗体不应污染段落级 bold ────────────────────────────

describe('Mixed bold deserialization', () => {
  const MIXED_JSON = JSON.stringify({
    root: {
      children: [
        {
          children: [
            {
              format: 1,
              style: 'font-size: 14px; line-height: 20px; font-weight: 700',
              text: 'Hhh',
              type: 'extended-text',
            },
            {
              format: 0,
              style: 'font-size: 14px; line-height: 20px; font-weight: 400',
              text: 'jjjjj',
              type: 'extended-text',
            },
          ],
          style: 'text-align: left;',
          type: 'katana-paragraph',
        },
      ],
      type: 'root',
    },
  });

  it('段落级 style.bold 为 false（不从第一个子节点 format 继承）', () => {
    const block = textBlock(MIXED_JSON);
    expect(block.data.style.bold).toBe(false);
  });

  it('"Hhh" run 为 bold，"jjjjj" run 为非 bold', () => {
    const block = textBlock(MIXED_JSON);
    expect(block.data.text).toBe('Hhhjjjjj');
    expect(block.data.runs).toHaveLength(2);
    expect(block.data.runs[0].text).toBe('Hhh');
    expect(block.data.runs[0].style.bold).toBe(true);
    expect(block.data.runs[1].text).toBe('jjjjj');
    expect(block.data.runs[1].style.bold).toBe(false);
  });

  it('全 bold children 但 paragraph 无 format → 段落级 bold=false（inline bold 保留在 run 中）', () => {
    const allBoldJson = JSON.stringify({
      root: {
        children: [
          {
            children: [
              {
                format: 1,
                style: 'font-size: 14px; line-height: 20px; font-weight: 700',
                text: 'AllBold',
                type: 'extended-text',
              },
            ],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });
    const block = textBlock(allBoldJson);
    // paragraph 本身无 format，bold 不应从子节点继承
    expect(block.data.style.bold).toBe(false);
    // 但 run 级别保留 bold
    expect(block.data.runs[0].style.bold).toBe(true);
  });

  it('全非 bold JSON → 段落级 bold 为 false', () => {
    const noBoldJson = JSON.stringify({
      root: {
        children: [
          {
            children: [
              {
                format: 0,
                style: 'font-size: 14px; line-height: 20px; font-weight: 400',
                text: 'NoBold',
                type: 'extended-text',
              },
            ],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });
    const block = textBlock(noBoldJson);
    expect(block.data.style.bold).toBe(false);
  });
});

// ─── Toolbar：光标在非粗体末尾不应高亮 B ──────────────────────────────

describe('getToolbarTextStyleAtSelection at mixed-bold text end', () => {
  const boldRuns: EditorTextRun[] = [
    ...createTextRunsFromText('Hhh', { ...BASE_STYLE, bold: true }),
    ...createTextRunsFromText('jjjjj', { ...BASE_STYLE, bold: false }),
  ];

  it('collapsed cursor at end of non-bold text → bold=false', () => {
    // 光标在 "Hhhjjjjj" 末尾 (pos 8)，落在 "jjjjj" 非粗体 run 内
    const style = getToolbarTextStyleAtSelection(
      boldRuns,
      { start: 8, end: 8 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('collapsed cursor at start of bold text → bold=true', () => {
    // 光标在 "Hhh" 开头 (pos 0)，落在 "Hhh" 粗体 run 内
    const style = getToolbarTextStyleAtSelection(
      boldRuns,
      { start: 0, end: 0 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('collapsed cursor at bold/non-bold boundary (pos 3) → bold=false', () => {
    // pos 3 落在 "jjjjj" run（非粗体），不在 "Hhh" run 内
    // getTextStyleAtSelection: lookupOffset=3, run0 end=3 → 不匹配, run1 start=3 → 匹配
    const style = getToolbarTextStyleAtSelection(
      boldRuns,
      { start: 3, end: 3 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('range selection across bold+non-bold → bold=false (intersection)', () => {
    const style = getToolbarTextStyleAtSelection(
      boldRuns,
      { start: 0, end: 8 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('range selection within bold only → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      boldRuns,
      { start: 0, end: 3 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });
});
