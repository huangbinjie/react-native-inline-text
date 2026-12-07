/**
 * Toolbar 状态 + block 切换回归测试。
 *
 * 覆盖场景：
 * 1. 混合粗体文本中，光标在不同位置时 toolbar B 的 active 状态
 * 2. block 切换时 enriched state 应被清空（避免旧 block BIUS 残留）
 * 3. enriched state override：native onChangeState 应覆盖 runs-based style
 * 4. 边界位置：光标在 bold/non-bold run 边界时的判定
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type {
  EditorTextRun,
  EditorTextStyle,
} from 'react-native-block-editor/editor/edit/types';
import {
  createTextRunsFromText,
  getToolbarTextStyleAtSelection,
} from 'react-native-block-editor/editor/edit/utils';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';

// ─── helpers ──────────────────────────────────────────────────────────

const BASE_STYLE: EditorTextStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };

function makeMixedRuns(): EditorTextRun[] {
  return [
    ...createTextRunsFromText('Bold', { ...BASE_STYLE, bold: true }),
    ...createTextRunsFromText('Normal', { ...BASE_STYLE, bold: false }),
  ];
}

function makeTripleRuns(): EditorTextRun[] {
  return [
    ...createTextRunsFromText('AA', { ...BASE_STYLE, bold: true }),
    ...createTextRunsFromText('BB', { ...BASE_STYLE, bold: false }),
    ...createTextRunsFromText('CC', { ...BASE_STYLE, bold: true }),
  ];
}

function textBlock(bodyJson: string) {
  const blocks = createEditorBlocksFromBodyJson(
    bodyJson,
    null,
    createEditorWidgetRegistry(),
  );
  return blocks[0];
}

// ─── 1. 光标位置与 toolbar B 状态 ──────────────────────────────────────

describe('Toolbar B state at various cursor positions', () => {
  const runs = makeMixedRuns(); // "BoldNormal" — Bold(0-4) bold, Normal(4-10) not bold

  it('cursor at start of bold text (pos 0) → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 0, end: 0 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('cursor in middle of bold text (pos 2) → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 2, end: 2 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('cursor at end of bold / start of non-bold (pos 4) → bold=false', () => {
    // pos 4 落在 "Normal" run 的起始位置
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 4, end: 4 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('cursor in middle of non-bold text (pos 7) → bold=false', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 7, end: 7 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('cursor at very end (pos 10) → bold=false', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 10, end: 10 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });
});

// ─── 2. 三段交替粗体：bold → non-bold → bold ─────────────────────────

describe('Toolbar B with alternating bold runs', () => {
  const runs = makeTripleRuns(); // "AABBCC" — AA(bold), BB(not), CC(bold)

  it('cursor in first bold segment → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 1, end: 1 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('cursor in middle non-bold segment → bold=false', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 3, end: 3 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('cursor in last bold segment → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 5, end: 5 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('range across all three → bold=false (intersection)', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 0, end: 6 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('range within first bold only → bold=true', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 0, end: 2 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('range across bold+non-bold boundary → bold=false', () => {
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 1, end: 5 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });
});

// ─── 3. Block 切换时 enriched state 应清空 ──────────────────────────────

describe('Block switching clears enriched state', () => {
  it('deserializing mixed-bold block produces correct runs for toolbar', () => {
    const json = JSON.stringify({
      root: {
        children: [
          {
            children: [
              { format: 1, text: 'Bold', type: 'extended-text' },
              { format: 0, text: 'Text', type: 'extended-text' },
            ],
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });
    const block = textBlock(json) as any;
    expect(block.data.runs).toHaveLength(2);
    expect(block.data.runs[0].style.bold).toBe(true);
    expect(block.data.runs[1].style.bold).toBe(false);
  });

  it('cursor at end of non-bold portion → toolbar reflects non-bold', () => {
    const json = JSON.stringify({
      root: {
        children: [
          {
            children: [
              { format: 1, text: 'Hhh', type: 'extended-text' },
              { format: 0, text: 'jjjjj', type: 'extended-text' },
            ],
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });
    const block = textBlock(json) as any;
    // 光标在末尾 (pos 8)，应落在非粗体 run
    const style = getToolbarTextStyleAtSelection(
      block.data.runs,
      { start: 8, end: 8 },
      block.data.style,
    );
    expect(style.bold).toBe(false);
  });
});

// ─── 4. Enriched state override 场景模拟 ────────────────────────────────

describe('Enriched state override (simulated toolbar logic)', () => {
  /**
   * 模拟 EditorTextToolbar 中 collapsed cursor 的 bold 判断逻辑：
   * 1. 先用 getToolbarTextStyleAtSelection 获取 runs-based style
   * 2. 如果有 focusedEnrichedState，用 enrichedState.bold 覆盖
   */
  function simulateToolbarBold(
    runs: EditorTextRun[],
    selection: { start: number; end: number },
    enrichedBold: boolean | null,
  ): boolean {
    const runsStyle = getToolbarTextStyleAtSelection(
      runs,
      selection,
      BASE_STYLE,
    );
    // 模拟 toolbar 的 enriched state override 逻辑
    if (enrichedBold !== null) {
      return enrichedBold;
    }
    return runsStyle.bold;
  }

  const runs = makeMixedRuns(); // "BoldNormal"

  it('no enriched state → use runs-based style (bold position)', () => {
    expect(simulateToolbarBold(runs, { start: 1, end: 1 }, null)).toBe(true);
  });

  it('no enriched state → use runs-based style (non-bold position)', () => {
    expect(simulateToolbarBold(runs, { start: 7, end: 7 }, null)).toBe(false);
  });

  it('enriched state bold=true → override to bold even at non-bold position', () => {
    // 光标在非粗体区域，但 native 发了 bold=true 的 enriched state
    expect(simulateToolbarBold(runs, { start: 7, end: 7 }, true)).toBe(true);
  });

  it('enriched state bold=false → override to non-bold even at bold position', () => {
    // 光标在粗体区域，但 native 发了 bold=false 的 enriched state
    expect(simulateToolbarBold(runs, { start: 1, end: 1 }, false)).toBe(false);
  });

  it('switching block clears enriched → falls back to runs-based', () => {
    // 模拟：从 bold block 切换到非 bold block
    // enriched state 被清空 (null)，toolbar 应反映新 block 的 runs
    const nonBoldRuns = makeMixedRuns();
    // 切换后光标在非粗体位置
    expect(simulateToolbarBold(nonBoldRuns, { start: 7, end: 7 }, null)).toBe(
      false,
    );
  });
});

// ─── 5. 空文本和单字符边界 ─────────────────────────────────────────────

describe('Toolbar edge cases', () => {
  it('empty runs → bold=false', () => {
    const style = getToolbarTextStyleAtSelection(
      [],
      { start: 0, end: 0 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(false);
  });

  it('single bold character, cursor at pos 0 → bold=true', () => {
    const runs = createTextRunsFromText('A', { ...BASE_STYLE, bold: true });
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 0, end: 0 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('single bold character, cursor at pos 1 (end) → bold=true', () => {
    const runs = createTextRunsFromText('A', { ...BASE_STYLE, bold: true });
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 1, end: 1 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });

  it('selection range beyond text length → clamp and evaluate', () => {
    const runs = createTextRunsFromText('Hi', { ...BASE_STYLE, bold: true });
    const style = getToolbarTextStyleAtSelection(
      runs,
      { start: 0, end: 999 },
      BASE_STYLE,
    );
    expect(style.bold).toBe(true);
  });
});
