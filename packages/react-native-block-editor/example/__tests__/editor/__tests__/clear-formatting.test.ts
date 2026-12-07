/**
 * clear-formatting — text-runs 工具函数测试。
 *
 * 覆盖：
 * - applyStyleToTextRuns：选区内 runs 样式重置
 * - removeLinkFromTextRuns：选区内 link 移除（部分选中只去一半）
 * - hasSelectedRunsFormatting：选区内是否有可清除格式
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  applyStyleToTextRuns,
  createTextRunsFromText,
  getPlainTextFromRuns,
  hasSelectedRunsFormatting,
  removeLinkFromTextRuns,
} from 'react-native-block-editor/editor/core/text/text-runs';
import type {
  EditorTextRun,
  EditorTextStyle,
} from 'react-native-block-editor/editor/core/text/types';

const DEF = DEFAULT_EDITOR_TEXT_STYLE;

/** 辅助：创建带格式的 runs */
function run(
  text: string,
  overrides: Partial<EditorTextStyle> = {},
  link?: { url: string } | null,
): EditorTextRun {
  return {
    link: link ? { text, url: link.url } : null,
    style: { ...DEF, ...overrides },
    text,
  };
}

// ---------------------------------------------------------------------------
// applyStyleToTextRuns
// ---------------------------------------------------------------------------
describe('applyStyleToTextRuns', () => {
  it('applies updater to selected runs only', () => {
    const runs = [run('Hello '), run('World', { bold: true })];
    const result = applyStyleToTextRuns(runs, { start: 6, end: 11 }, s => ({
      ...s,
      bold: false,
    }));
    // before: "Hello " (unchanged), selected: "World" (bold→false)
    expect(result[0].style.bold).toBe(false); // normalized: merged since same style
    // All text preserved
    expect(getPlainTextFromRuns(result)).toBe('Hello World');
  });

  it('preserves alignment when clearing formatting', () => {
    const runs = [run('test', { bold: true, italic: true })];
    const result = applyStyleToTextRuns(runs, { start: 0, end: 4 }, s => ({
      ...s,
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      color: undefined,
    }));
    expect(result[0].style.align).toBe('left');
    expect(result[0].style.bold).toBe(false);
    expect(result[0].style.italic).toBe(false);
  });

  it('clears color from selected runs', () => {
    const runs = [
      run('red ', { color: '#ff0000' }),
      run('blue', { color: '#0000ff' }),
    ];
    const result = applyStyleToTextRuns(runs, { start: 0, end: 8 }, s => ({
      ...s,
      color: undefined,
    }));
    result.forEach(r => {
      expect(r.style.color).toBeUndefined();
    });
  });

  it('clears fontSize from selected runs', () => {
    const runs = [
      run('big', { fontSize: 24 }),
      run(' small', { fontSize: 12 }),
    ];
    const result = applyStyleToTextRuns(runs, { start: 0, end: 9 }, s => ({
      ...s,
      fontSize: DEF.fontSize,
    }));
    result.forEach(r => {
      expect(r.style.fontSize).toBe(DEF.fontSize);
    });
  });

  it('splits runs at selection boundary', () => {
    const runs = [run('Hello World', { bold: true })];
    // Select only "lo Wor" (indices 3-8)
    const result = applyStyleToTextRuns(runs, { start: 3, end: 8 }, s => ({
      ...s,
      bold: false,
    }));
    // Should produce 3 runs: "Hel" (bold), "lo Wo" (not bold), "rld" (bold)
    const plain = getPlainTextFromRuns(result);
    expect(plain).toBe('Hello World');
    // Find the non-bold run
    const nonBold = result.find(r => !r.style.bold);
    expect(nonBold?.text).toBe('lo Wo');
  });

  it('empty selection returns runs unchanged', () => {
    const runs = [run('test', { bold: true })];
    const result = applyStyleToTextRuns(runs, { start: 2, end: 2 }, s => ({
      ...s,
      bold: false,
    }));
    expect(getPlainTextFromRuns(result)).toBe('test');
    expect(result[0].style.bold).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// removeLinkFromTextRuns
// ---------------------------------------------------------------------------
describe('removeLinkFromTextRuns', () => {
  it('removes link from selected portion only', () => {
    const runs = [
      run('click ', {}),
      run('here', {}, { url: 'https://x.com' }),
      run(' end', {}),
    ];
    // Select only "here" (indices 6-10)
    const result = removeLinkFromTextRuns(runs, { start: 6, end: 10 });
    expect(getPlainTextFromRuns(result)).toBe('click here end');
    // "here" should have no link (link field is null or absent)
    const hereRun = result.find(r => r.text === 'here');
    expect(hereRun?.link).toBeFalsy();
  });

  it('partial link selection: only selected portion loses link', () => {
    // "HelloWorld" is one linked run
    const runs = [run('HelloWorld', {}, { url: 'https://x.com' })];
    // Select "lo" (indices 3-5) — partial
    const result = removeLinkFromTextRuns(runs, { start: 3, end: 5 });
    expect(getPlainTextFromRuns(result)).toBe('HelloWorld');
    // Should produce 3 runs: "Hel" (linked), "lo" (no link), "World" (linked)
    expect(result).toHaveLength(3);
    expect(result[0].link?.url).toBe('https://x.com');
    expect(result[0].text).toBe('Hel');
    expect(result[1].link).toBeNull();
    expect(result[1].text).toBe('lo');
    expect(result[2].link?.url).toBe('https://x.com');
    expect(result[2].text).toBe('World');
  });

  it('full selection removes all links', () => {
    const runs = [
      run('one', {}, { url: 'https://a.com' }),
      run(' two', {}, { url: 'https://b.com' }),
    ];
    const result = removeLinkFromTextRuns(runs, { start: 0, end: 7 });
    result.forEach(r => {
      expect(r.link).toBeNull();
    });
    expect(getPlainTextFromRuns(result)).toBe('one two');
  });

  it('no-link runs pass through unchanged', () => {
    const runs = [run('plain text')];
    const result = removeLinkFromTextRuns(runs, { start: 0, end: 11 });
    expect(getPlainTextFromRuns(result)).toBe('plain text');
    result.forEach(r => {
      expect(r.link).toBeNull();
    });
  });
});

// ---------------------------------------------------------------------------
// hasSelectedRunsFormatting
// ---------------------------------------------------------------------------
describe('hasSelectedRunsFormatting', () => {
  const plainRuns = createTextRunsFromText('hello world');

  it('returns false for plain text with default style', () => {
    expect(hasSelectedRunsFormatting(plainRuns, { start: 0, end: 5 })).toBe(
      false,
    );
  });

  it('uses the block baseline for Web default typography', () => {
    const webDefaultStyle: EditorTextStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      lineHeight: 20,
      size: 'sm',
    };
    const runs = createTextRunsFromText('hello', webDefaultStyle);

    expect(
      hasSelectedRunsFormatting(runs, { start: 0, end: 5 }, webDefaultStyle),
    ).toBe(false);
  });

  it('returns true when bold', () => {
    const runs = [run('hello ', {}), run('world', { bold: true })];
    expect(hasSelectedRunsFormatting(runs, { start: 6, end: 11 })).toBe(true);
  });

  it('returns true when italic', () => {
    const runs = [run('text', { italic: true })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 4 })).toBe(true);
  });

  it('returns true when underline', () => {
    const runs = [run('text', { underline: true })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 4 })).toBe(true);
  });

  it('returns true when strikethrough', () => {
    const runs = [run('text', { strikethrough: true })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 4 })).toBe(true);
  });

  it('returns true when color is set', () => {
    const runs = [run('red', { color: '#ff0000' })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 3 })).toBe(true);
  });

  it('returns true when fontSize differs', () => {
    const runs = [run('big', { fontSize: 24 })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 3 })).toBe(true);
  });

  it('returns true when fontFamily differs', () => {
    const runs = [run('mono', { fontFamily: 'mono' })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 4 })).toBe(true);
  });

  it('returns true when link present', () => {
    const runs = [run('link', {}, { url: 'https://x.com' })];
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 4 })).toBe(true);
  });

  it('returns true for mixed: some runs plain, some formatted', () => {
    const runs = [run('plain '), run('bold', { bold: true })];
    // Selecting only "plain " — no formatting
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 6 })).toBe(false);
    // Selecting "bold" — has formatting
    expect(hasSelectedRunsFormatting(runs, { start: 6, end: 10 })).toBe(true);
    // Selecting both — has formatting (one run is bold)
    expect(hasSelectedRunsFormatting(runs, { start: 0, end: 10 })).toBe(true);
  });

  it('returns false for collapsed selection', () => {
    const runs = [run('bold', { bold: true })];
    expect(hasSelectedRunsFormatting(runs, { start: 2, end: 2 })).toBe(false);
  });

  it('returns false for empty runs', () => {
    expect(hasSelectedRunsFormatting([], { start: 0, end: 0 })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// integration: clearFormatting-style flow (applyStyle + removeLink)
// ---------------------------------------------------------------------------
describe('clearFormatting integration', () => {
  it('clears BIUS + color + link from selected range', () => {
    const runs = [
      run('normal ', {}),
      run(
        'bold red link',
        { bold: true, color: '#ff0000' },
        { url: 'https://x.com' },
      ),
      run(' end', {}),
    ];
    // Select "bold red link" (indices 7-20)
    const sel = { start: 7, end: 20 };

    // Step 1: clear formatting
    let nextRuns = applyStyleToTextRuns(runs, sel, s => ({
      ...s,
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      color: undefined,
      fontSize: DEF.fontSize,
      fontFamily: DEF.fontFamily,
      lineHeight: DEF.lineHeight,
      size: DEF.size,
    }));

    // Step 2: clear links
    nextRuns = removeLinkFromTextRuns(nextRuns, sel);

    expect(getPlainTextFromRuns(nextRuns)).toBe('normal bold red link end');

    // Selected portion should have default style, no link
    // normalizeTextRuns may merge adjacent same-style runs
    const selectedRun = nextRuns.find(r => r.text.includes('bold red link'));
    expect(selectedRun?.style.bold).toBe(false);
    expect(selectedRun?.style.color).toBeUndefined();
    expect(selectedRun?.link).toBeFalsy();

    // Before/after — normalizeTextRuns may merge adjacent same-style runs,
    // so just verify the full text and that no run in the result has bold
    nextRuns.forEach(r => {
      expect(r.style.bold).toBe(false);
    });
  });

  it('hasSelectedRunsFormatting returns false after clearing', () => {
    const runs = [
      run('plain '),
      run(
        'formatted',
        { bold: true, color: '#ff0000' },
        { url: 'https://x.com' },
      ),
    ];
    const sel = { start: 6, end: 15 };

    // Before clearing: has formatting
    expect(hasSelectedRunsFormatting(runs, sel)).toBe(true);

    // Clear
    let nextRuns = applyStyleToTextRuns(runs, sel, s => ({
      ...s,
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      color: undefined,
      fontSize: DEF.fontSize,
      fontFamily: DEF.fontFamily,
      lineHeight: DEF.lineHeight,
      size: DEF.size,
    }));
    nextRuns = removeLinkFromTextRuns(nextRuns, sel);

    // After clearing: no formatting
    expect(hasSelectedRunsFormatting(nextRuns, sel)).toBe(false);
  });
});
