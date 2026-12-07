/**
 * Toolbar selectedStyle 计算逻辑测试。
 *
 * 覆盖场景：
 * 1. enriched state 优先于 runs-based style（toggle 后 BIUS 立即反映）
 * 2. null selection + 有 enriched state → BIUS 用 enriched，align 用 enriched
 * 3. null selection + 无 enriched state → 从第一个 run 推导 BIUS
 * 4. collapsed/range selection + 有 enriched state → BIUS 用 enriched 覆盖
 * 5. collapsed/range selection + 无 enriched state → 纯 runs 查询
 * 6. enriched state 为 null 时 BIUS 回退到 runs
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type {
  EditorTextRun,
  EditorTextStyle,
} from 'react-native-block-editor/editor/edit/types';
import { getToolbarTextStyleAtSelection } from 'react-native-block-editor/editor/edit/utils';

const BASE_STYLE: EditorTextStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };

/**
 * 用于验证工具栏优先级的简化格式状态。
 */
interface EnrichedStyleState {
  alignment?: string;
  bold?: { isActive: boolean };
  h1?: { isActive: boolean };
  h2?: { isActive: boolean };
  h3?: { isActive: boolean };
  h4?: { isActive: boolean };
  h5?: { isActive: boolean };
  h6?: { isActive: boolean };
  italic?: { isActive: boolean };
  orderedList?: { isActive: boolean };
  strikeThrough?: { isActive: boolean };
  underline?: { isActive: boolean };
  unorderedList?: { isActive: boolean };
}

function makeRuns(
  bold: boolean = false,
  italic: boolean = false,
): EditorTextRun[] {
  return [
    {
      link: null,
      style: { ...BASE_STYLE, bold, italic },
      text: 'Hello World',
    },
  ];
}

function makeEnrichedState(
  overrides: Partial<EnrichedStyleState> = {},
): EnrichedStyleState {
  return {
    alignment: 'left',
    bold: { isActive: false },
    h1: { isActive: false },
    h2: { isActive: false },
    h3: { isActive: false },
    h4: { isActive: false },
    h5: { isActive: false },
    h6: { isActive: false },
    italic: { isActive: false },
    orderedList: { isActive: false },
    strikeThrough: { isActive: false },
    underline: { isActive: false },
    unorderedList: { isActive: false },
    ...overrides,
  };
}

/**
 * 模拟 RichTextEditor 的 selectedStyle 计算逻辑（简化版）。
 * 核心：enriched state 始终优先覆盖 BIUS。
 */
function computeSelectedStyle(
  focusedData: { runs: EditorTextRun[]; style: EditorTextStyle } | null,
  focusedSelection: { start: number; end: number } | null,
  focusedEnrichedState: EnrichedStyleState | null,
): EditorTextStyle | null {
  if (!focusedData) return null;

  const resolveAlign = () => {
    if (focusedEnrichedState) {
      const ea: string = focusedEnrichedState.alignment ?? '';
      if (ea === 'left' || ea === 'center' || ea === 'right') {
        return ea as EditorTextStyle['align'];
      }
    }
    return focusedData.style.align;
  };

  // null selection
  if (!focusedSelection) {
    if (focusedEnrichedState) {
      return {
        ...focusedData.style,
        align: resolveAlign(),
        bold: focusedEnrichedState.bold?.isActive ?? focusedData.style.bold,
        italic:
          focusedEnrichedState.italic?.isActive ?? focusedData.style.italic,
        strikethrough:
          focusedEnrichedState.strikeThrough?.isActive ??
          focusedData.style.strikethrough,
        underline:
          focusedEnrichedState.underline?.isActive ??
          focusedData.style.underline,
      };
    }
    const firstRun = focusedData.runs?.[0]?.style;
    return {
      ...focusedData.style,
      align: resolveAlign(),
      bold: firstRun?.bold ?? focusedData.style.bold,
      italic: firstRun?.italic ?? focusedData.style.italic,
      strikethrough: firstRun?.strikethrough ?? focusedData.style.strikethrough,
      underline: firstRun?.underline ?? focusedData.style.underline,
    };
  }

  // 有 runs 查询
  const runsStyle = getToolbarTextStyleAtSelection(
    focusedData.runs,
    focusedSelection,
    focusedData.style,
  );

  if (focusedEnrichedState) {
    return {
      ...runsStyle,
      align: resolveAlign(),
      bold: focusedEnrichedState.bold?.isActive ?? runsStyle.bold,
      italic: focusedEnrichedState.italic?.isActive ?? runsStyle.italic,
      strikethrough:
        focusedEnrichedState.strikeThrough?.isActive ?? runsStyle.strikethrough,
      underline:
        focusedEnrichedState.underline?.isActive ?? runsStyle.underline,
    };
  }

  return { ...runsStyle, align: focusedData.style.align };
}

describe('Toolbar selectedStyle — enriched state priority', () => {
  const runs = makeRuns(false, false); // 无格式文本

  it('null selection + 有 enriched italic → italic=true', () => {
    const state = makeEnrichedState({
      italic: { isActive: true },
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      null,
      state,
    );

    expect(style?.italic).toBe(true);
    expect(style?.bold).toBe(false); // runs 无 bold, enriched 无 bold
  });

  it('null selection + 无 enriched state + runs 无格式 → italic=false', () => {
    const style = computeSelectedStyle({ runs, style: BASE_STYLE }, null, null);

    expect(style?.italic).toBe(false);
  });

  it('null selection + 无 enriched state + runs 有 italic → italic=true', () => {
    const italicRuns = makeRuns(false, true);
    const style = computeSelectedStyle(
      { runs: italicRuns, style: BASE_STYLE },
      null,
      null,
    );

    expect(style?.italic).toBe(true);
  });

  it('collapsed selection + enriched bold=true 覆盖 runs bold=false', () => {
    const state = makeEnrichedState({
      bold: { isActive: true },
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      { start: 5, end: 5 },
      state,
    );

    expect(style?.bold).toBe(true);
  });

  it('range selection + enriched italic=true 覆盖 runs italic=false', () => {
    const state = makeEnrichedState({
      italic: { isActive: true },
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      { start: 0, end: 5 },
      state,
    );

    expect(style?.italic).toBe(true);
  });

  it('无 enriched state + collapsed selection → 纯 runs 查询', () => {
    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      { start: 5, end: 5 },
      null,
    );

    // runs 无格式 → italic=false
    expect(style?.italic).toBe(false);
  });

  it('enriched alignment 覆盖 block align', () => {
    const state = makeEnrichedState({
      alignment: 'center',
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      null,
      state,
    );

    expect(style?.align).toBe('center');
  });

  it('无 enriched alignment → 用 block.style.align', () => {
    const style = computeSelectedStyle(
      { runs, style: { ...BASE_STYLE, align: 'right' } },
      null,
      null,
    );

    expect(style?.align).toBe('right');
  });

  it('focusedData=null → return null', () => {
    const style = computeSelectedStyle(null, null, null);
    expect(style).toBeNull();
  });

  it('enriched state 全部 BIUS=true: 4 个字段全反映', () => {
    const state = makeEnrichedState({
      bold: { isActive: true },
      italic: { isActive: true },
      strikeThrough: { isActive: true },
      underline: { isActive: true },
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      null,
      state,
    );

    expect(style?.bold).toBe(true);
    expect(style?.italic).toBe(true);
    expect(style?.strikethrough).toBe(true);
    expect(style?.underline).toBe(true);
  });

  it('enriched italic=true 但 strikethrough undefined → 用 runs fallback', () => {
    const state = makeEnrichedState({
      italic: { isActive: true },
      strikeThrough: undefined as unknown as { isActive: boolean },
    });

    const style = computeSelectedStyle(
      { runs, style: BASE_STYLE },
      null,
      state,
    );

    expect(style?.italic).toBe(true);
    // strikeThrough undefined → ?? fallback → runs style (false)
    expect(style?.strikethrough).toBe(false);
  });
});
