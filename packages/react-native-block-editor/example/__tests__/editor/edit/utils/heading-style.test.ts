import { createTextRunsFromText } from 'react-native-block-editor/editor/core/text/text-runs';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/edit/constants';
import type { EditorTextRun } from 'react-native-block-editor/editor/edit/types';

import { HEADING_TEXT_STYLE_MAP } from "@package-test/components/molecules/editor-widgets/text/headingConstants";
import { applyHeadingStyleToRuns } from "@package-test/components/molecules/editor-widgets/text/headingStyle";

import { applyHeadingToSourceNode } from "@package-test/components/molecules/editor-widgets/text/headingSource";

function buildRuns(
  text: string,
  overrides: Partial<EditorTextRun['style']> = {},
): EditorTextRun[] {
  const style = { ...DEFAULT_EDITOR_TEXT_STYLE, ...overrides };
  return createTextRunsFromText(text, style);
}

describe('applyHeadingStyleToRuns', () => {
  describe('when nextHeading is set (paragraph → heading)', () => {
    it('overrides bold / fontSize / lineHeight to the heading defaults (h1)', () => {
      const runs = buildRuns('hello');

      const next = applyHeadingStyleToRuns(runs, 'h1');

      expect(next[0].style.bold).toBe(true);
      expect(next[0].style.fontSize).toBe(HEADING_TEXT_STYLE_MAP.h1.fontSize);
      expect(next[0].style.lineHeight).toBe(
        HEADING_TEXT_STYLE_MAP.h1.lineHeight,
      );
    });

    it('keeps non-heading inline overrides (color, italic)', () => {
      const runs = buildRuns('hello', {
        color: '#f00',
        italic: true,
        underline: true,
      });

      const next = applyHeadingStyleToRuns(runs, 'h1');

      expect(next[0].style.color).toBe('#f00');
      expect(next[0].style.italic).toBe(true);
      expect(next[0].style.underline).toBe(true);
    });

    it('does not mutate the input runs (returns new array)', () => {
      const runs = buildRuns('hello');
      const snapshot = runs.map(r => ({ ...r, style: { ...r.style } }));

      applyHeadingStyleToRuns(runs, 'h1');

      expect(runs).toEqual(snapshot);
    });

    it('handles each heading level with its own fontSize/lineHeight', () => {
      const runs = buildRuns('hello');

      for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const) {
        const next = applyHeadingStyleToRuns(runs, tag);
        expect(next[0].style.fontSize).toBe(
          HEADING_TEXT_STYLE_MAP[tag].fontSize,
        );
        expect(next[0].style.lineHeight).toBe(
          HEADING_TEXT_STYLE_MAP[tag].lineHeight,
        );
      }
    });
  });

  describe('when nextHeading is null (heading → paragraph)', () => {
    it('clamps heading fontSize (h1 preset 30/42) down to paragraph default (14/22.4)', () => {
      const runs = buildRuns('hello', {
        bold: true,
        fontSize: HEADING_TEXT_STYLE_MAP.h1.fontSize,
        lineHeight: HEADING_TEXT_STYLE_MAP.h1.lineHeight,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      expect(next[0].style.bold).toBe(false);
      expect(next[0].style.fontSize).toBe(14);
      expect(next[0].style.lineHeight).toBe(22.4);
    });

    // 方案 A：两元素组判断意为「不在 HEADING 预设内的字号组合」是合法用户值
    // （例如 web 下发的 1.875rem=30px 配默认 lineHeight=20，或旧预设 24/34残留
    // 恰好不是当前任一 heading tag 的二元组），退出 heading 时应保留字号不变。
    it('preserves fontSize/lineHeight pair that does not match any heading preset (24/34 legacy data)', () => {
      const runs = buildRuns('hello', {
        bold: true,
        fontSize: 24,
        lineHeight: 34,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      // 24/34 不在 HEADING_TEXT_STYLE_MAP 任何 tag 的预设二元组里（h1 是 30/42），
      // 被视为「合法用户自定义字号」保留，不会被 clamp 到默认，bold 也同步保留。
      expect(next[0].style.fontSize).toBe(24);
      expect(next[0].style.lineHeight).toBe(34);
      expect(next[0].style.bold).toBe(true);
    });

    it('keeps user-typed fontSize below paragraph default (e.g. 12)', () => {
      const runs = buildRuns('hello', {
        bold: true,
        fontSize: 12,
        lineHeight: 18,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      expect(next[0].style.fontSize).toBe(12);
      expect(next[0].style.lineHeight).toBe(18);
      // 没有回落（fontSize/lineHeight 都 ≤ paragraph 默认）→ bold 不动
      expect(next[0].style.bold).toBe(true);
    });

    it('keeps fontSize exactly at paragraph default (14) unchanged', () => {
      const runs = buildRuns('hello', {
        bold: true,
        fontSize: 14,
        lineHeight: 20,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      expect(next[0].style.fontSize).toBe(14);
      expect(next[0].style.lineHeight).toBe(20);
      // 同上：没回落 → bold 不动
      expect(next[0].style.bold).toBe(true);
    });

    it('preserves color / italic / underline when exiting heading', () => {
      const runs = buildRuns('hello', {
        color: '#abc',
        italic: true,
        underline: true,
        bold: true,
        fontSize: HEADING_TEXT_STYLE_MAP.h1.fontSize,
        lineHeight: HEADING_TEXT_STYLE_MAP.h1.lineHeight,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      expect(next[0].style.color).toBe('#abc');
      expect(next[0].style.italic).toBe(true);
      expect(next[0].style.underline).toBe(true);
    });

    // Regression: 用户在 paragraph 普通段落里用 inline `<b>` 加粗 —— 这种 runs
    // fontSize=14 没问题，bold=true 必须被保留，不能被「heading-exit 逻辑」误清。
    // 触发场景： handleChangeBlockTextHtml 每次输入都会被调用，所以即使
    // effectiveHeading=null 也只允许在「真有 heading residue（fontSize > 14）」时
    // 才清 bold，否则会破坏普通的 inline 加粗 typing style。
    it('does NOT clear inline bold when paragraph block has user-applied bold (no heading residue)', () => {
      const runs = buildRuns('hello', {
        bold: true,
        fontSize: 14,
        lineHeight: 20,
      });

      const next = applyHeadingStyleToRuns(runs, null);

      expect(next[0].style.bold).toBe(true);
      expect(next[0].style.fontSize).toBe(14);
      expect(next[0].style.lineHeight).toBe(20);
    });

    it.each([
      [14, 19.6],
      [17, 26],
    ])(
      'clears H4 formatting from %s pt runs when returning to Body',
      (fontSize, lineHeight) => {
        expect(HEADING_TEXT_STYLE_MAP.h4.fontSize).toBe(14);
        expect(HEADING_TEXT_STYLE_MAP.h4.lineHeight).toBe(19.6);
        const runs = buildRuns('hello', { bold: true, fontSize, lineHeight });

        const next = applyHeadingStyleToRuns(runs, null);

        expect(next[0].style.bold).toBe(false);
        expect(next[0].style.fontSize).toBe(14);
        expect(next[0].style.lineHeight).toBe(22.4);
      },
    );
  });
});

describe('applyHeadingToSourceNode', () => {
  it('returns undefined when no prevSourceNode and exiting to paragraph', () => {
    expect(applyHeadingToSourceNode(undefined, null)).toBeUndefined();
  });

  describe('entering heading (nextHeading = h1)', () => {
    it('replaces the saved typography while keeping other declarations', () => {
      const next = applyHeadingToSourceNode(
        {
          type: 'extended-heading',
          style: 'font-size: 14px; text-align: center;',
          textStyle: 'line-height: 26px; font-weight: 400; color: red;',
        },
        'h1',
      );

      expect(next?.style).not.toContain('font-size');
      expect(next?.style).toContain('text-align: center');
      expect(next?.textStyle).not.toMatch(/line-height|font-weight/);
      expect(next?.textStyle).toContain('color: red');
    });

    it('sets tag=h1 + type=heading when prevSourceNode has no heading type', () => {
      const next = applyHeadingToSourceNode(
        { type: 'katana-paragraph', tag: undefined },
        'h1',
      );

      expect(next?.tag).toBe('h1');
      expect(next?.type).toBe('heading');
    });

    it('preserves sourceNode heading type strings (round-trip compatibility)', () => {
      const next = applyHeadingToSourceNode(
        { type: 'extended-heading', indent: 1 },
        'h2',
      );

      expect(next?.tag).toBe('h2');
      // 不该把 'extended-heading' 重写为 'heading'
      expect(next?.type).toBe('extended-heading');
      // 其它字段透传
      expect(next?.indent).toBe(1);
    });
  });

  describe('exiting heading (nextHeading = null)', () => {
    it('deletes tag and sets type to katana-paragraph when prevSourceNode exists', () => {
      const next = applyHeadingToSourceNode(
        { type: 'extended-heading', tag: 'h1', indent: 0 },
        null,
      );

      expect(next?.tag).toBeUndefined();
      expect(next?.type).toBe('katana-paragraph');
      // 其它字段透传
      expect(next?.indent).toBe(0);
    });

    it('preserves indent when clearing heading (indent is orthogonal)', () => {
      const next = applyHeadingToSourceNode(
        { type: 'heading', tag: 'h3', indent: 2 },
        null,
      );

      expect(next?.indent).toBe(2);
    });
  });
});
