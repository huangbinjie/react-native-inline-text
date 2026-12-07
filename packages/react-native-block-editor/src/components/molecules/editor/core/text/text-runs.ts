/**
 * text-runs — 文本 run 操作工具函数。
 *
 * 所有操作 EditorTextRun[] 的函数集中在此：
 * run 创建、选取、分割、合并、样式应用、链接管理、文本协调等。
 *
 * ## 函数分类
 * - **Run 创建**：createTextRunsFromText、getPlainTextFromRuns、normalizeTextRuns
 * - **选取相关**：getTextStyleAtSelection、getToolbarTextStyleAtSelection、getLinkAtSelection 等
 * - **样式/链接应用**：applyStyleToTextRuns、applyLinkToTextRuns、removeLinkFromTextRuns
 * - **文本协调**：reconcileTextChangeWithPlainText、reconcileTextRunsWithPlainText
 * - **分割**：splitTextBlockAtSelection
 * - **辅助**：collapseSelectionToEnd、createEditorBlockId
 */
import { clamp, isEqual } from 'es-toolkit';

import { DEFAULT_EDITOR_TEXT_STYLE } from "./constants";
import type {
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextSelectionRange,
  EditorTextStyle,
} from "./types";
import type { EditorTextBlock } from "../../edit/types";
import { isDefaultTextColor } from "../../utils/colors";

import { createPrefixedId } from '../../utils/random';
import { sameTextLink } from './inlineTextNodes';

// ---------------------------------------------------------------------------
// ID 生成
// ---------------------------------------------------------------------------

export function createEditorBlockId(prefix: string) {
  return createPrefixedId(prefix);
}

// ---------------------------------------------------------------------------
// TextStyle 克隆/比较
// ---------------------------------------------------------------------------

export function cloneTextStyle(style: EditorTextStyle): EditorTextStyle {
  return { ...style };
}

function createLineBreakResetTextStyle(
  style: EditorTextStyle,
): EditorTextStyle {
  return {
    ...DEFAULT_EDITOR_TEXT_STYLE,
    align: style.align,
  };
}

function isSameTextStyle(first: EditorTextStyle, second: EditorTextStyle) {
  return (
    first.align === second.align &&
    first.backgroundColor === second.backgroundColor &&
    first.bold === second.bold &&
    first.color === second.color &&
    first.fontFamily === second.fontFamily &&
    first.fontSize === second.fontSize &&
    first.fontWeight === second.fontWeight &&
    first.italic === second.italic &&
    first.letterSpacing === second.letterSpacing &&
    first.lineHeight === second.lineHeight &&
    first.size === second.size &&
    Boolean(first.subscript) === Boolean(second.subscript) &&
    Boolean(first.superscript) === Boolean(second.superscript) &&
    first.strikethrough === second.strikethrough &&
    first.underline === second.underline
  );
}

/**
 * 判断两组 runs 的「用户可感知内容」是否完全等价：text + inline style + link。
 *
 * 用于 onChangeHtml 入口拦掉 focus/setValue 程序性回流（同一份 textStorage 的
 * 重复 serialize）。注意：纯 inline style 切换（如 toolbar B 加粗）也会回流,
 * 但此时 inline style 已变（bold:true→false 等），返回 false 让 caller 走
 * updateBlocks 把变更写入 RState + history。
 *
 * Runs 数量、顺序、text、style 全等才返回 true。
 */
export function areRunsInlineContentEqual(
  a: EditorTextRun[],
  b: EditorTextRun[],
): boolean {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.text !== y.text ||
      !isSameTextStyle(x.style, y.style) ||
      Boolean(x.colorExplicit) !== Boolean(y.colorExplicit) ||
      (x.protectedToken ?? null) !== (y.protectedToken ?? null) ||
      !sameTextLink(x.link, y.link) ||
      !isEqual(x.inlineContainers, y.inlineContainers)
    ) {
      return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Run 归一化
// ---------------------------------------------------------------------------

export function normalizeTextRuns(runs: EditorTextRun[]): EditorTextRun[] {
  return runs.reduce<EditorTextRun[]>((normalizedRuns, run) => {
    if (!run.text) {
      return normalizedRuns;
    }

    const nextRun: EditorTextRun = {
      ...(run.colorExplicit ? { colorExplicit: true } : {}),
      ...(run.inlineContainers
        ? { inlineContainers: run.inlineContainers }
        : {}),
      link: run.link ? { ...run.link, text: run.text } : null,
      protectedToken: run.protectedToken ?? null,
      style: cloneTextStyle(run.style),
      text: run.text,
    };
    const previousRun = normalizedRuns.at(-1);

    if (
      previousRun &&
      isEqual(previousRun.inlineContainers, nextRun.inlineContainers) &&
      isEqual(previousRun.link?.sourceNode, nextRun.link?.sourceNode) &&
      !previousRun.protectedToken &&
      !nextRun.protectedToken &&
      isSameTextStyle(previousRun.style, nextRun.style) &&
      Boolean(previousRun.colorExplicit) === Boolean(nextRun.colorExplicit) &&
      sameTextLink(previousRun.link, nextRun.link)
    ) {
      previousRun.text += nextRun.text;
      if (previousRun.link) {
        previousRun.link = {
          ...previousRun.link,
          text: previousRun.text,
        };
      }
      return normalizedRuns;
    }

    normalizedRuns.push(nextRun);
    return normalizedRuns;
  }, []);
}

// ---------------------------------------------------------------------------
// Run 创建
// ---------------------------------------------------------------------------

export function createTextRunsFromText(
  text: string,
  style: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
  link?: EditorTextLinkDraft | null,
): EditorTextRun[] {
  return text
    ? [
        {
          link: link ? { ...link, text } : null,
          style: cloneTextStyle(style),
          text,
        },
      ]
    : [];
}

export function getPlainTextFromRuns(runs: EditorTextRun[]) {
  return runs.map(run => run.text).join('');
}

/** Delete a token as one unit while retaining the ordinary selected text. */
export function deleteAtomicTokenFromRuns(
  runs: EditorTextRun[],
  selection: EditorTextSelectionRange,
) {
  const range = normalizeSelectionRange(
    selection,
    getPlainTextFromRuns(runs).length,
  );
  const collapsed = range.start === range.end;
  let start = range.start;
  let end = range.end;
  let cursor = 0;
  let touchesToken = false;

  for (const run of runs) {
    const runStart = cursor;
    const runEnd = cursor + run.text.length;
    cursor = runEnd;
    if (!run.protectedToken) continue;

    const overlaps = collapsed
      ? range.start > runStart && range.start <= runEnd
      : range.start < runEnd && range.end > runStart;
    if (!overlaps) continue;

    touchesToken = true;
    start = Math.min(start, runStart);
    end = Math.max(end, runEnd);
  }

  if (!touchesToken) return null;

  const { before, after } = splitRunsAroundRange(runs, { start, end });
  const nextRuns = normalizeTextRuns([...before, ...after]);
  return {
    runs: nextRuns,
    selection: { start, end: start },
    text: getPlainTextFromRuns(nextRuns),
  };
}

// ---------------------------------------------------------------------------
// 选取范围归一化
// ---------------------------------------------------------------------------

export function normalizeSelectionRange(
  range: EditorTextSelectionRange,
  textLength: number,
): EditorTextSelectionRange {
  const start = Math.max(0, Math.min(range.start, range.end, textLength));
  const end = Math.max(
    0,
    Math.min(Math.max(range.start, range.end), textLength),
  );

  return { start, end };
}

export function collapseSelectionToEnd(
  range: EditorTextSelectionRange,
): EditorTextSelectionRange {
  const end = Math.max(range.start, range.end);

  return { end, start: end };
}

// ---------------------------------------------------------------------------
// Run 切片 / 分割
// ---------------------------------------------------------------------------

function sliceRun(
  run: EditorTextRun,
  start: number,
  end: number,
): EditorTextRun | null {
  const text = run.text.slice(start, end);

  if (!text) {
    return null;
  }

  return {
    ...(run.colorExplicit ? { colorExplicit: true } : {}),
    ...(run.inlineContainers ? { inlineContainers: run.inlineContainers } : {}),
    link: run.link ? { ...run.link, text } : null,
    protectedToken: run.protectedToken ?? null,
    style: cloneTextStyle(run.style),
    text,
  };
}

export function splitRunsAroundRange(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
) {
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);
  const before: EditorTextRun[] = [];
  const selected: EditorTextRun[] = [];
  const after: EditorTextRun[] = [];
  let cursor = 0;

  runs.forEach(run => {
    const runStart = cursor;
    const runEnd = cursor + run.text.length;
    cursor = runEnd;

    const beforePart = sliceRun(
      run,
      0,
      Math.max(0, Math.min(normalizedRange.start - runStart, run.text.length)),
    );
    const selectedPart = sliceRun(
      run,
      Math.max(0, normalizedRange.start - runStart),
      Math.max(0, Math.min(normalizedRange.end - runStart, run.text.length)),
    );
    const afterPart = sliceRun(
      run,
      Math.max(0, Math.min(normalizedRange.end - runStart, run.text.length)),
      run.text.length,
    );

    if (beforePart) {
      before.push(beforePart);
    }
    if (selectedPart) {
      selected.push(selectedPart);
    }
    if (afterPart) {
      after.push(afterPart);
    }
  });

  return {
    after,
    before,
    range: normalizedRange,
    selected,
  };
}

// ---------------------------------------------------------------------------
// Block 分割
// ---------------------------------------------------------------------------

export function splitTextBlockAtSelection(
  block: EditorTextBlock,
  range: EditorTextSelectionRange,
) {
  const collapsedRange = collapseSelectionToEnd(range);
  const {
    after,
    before,
    range: normalizedRange,
  } = splitRunsAroundRange(block.data.runs, collapsedRange);
  const beforeText = getPlainTextFromRuns(before);
  const afterText = getPlainTextFromRuns(after);

  return {
    afterBlock: afterText
      ? {
          ...block,
          id: createEditorBlockId('text'),
          dirty: true as const,
          data: { ...block.data, runs: after, text: afterText },
        }
      : null,
    beforeBlock: beforeText
      ? {
          ...block,
          dirty: true as const,
          data: { ...block.data, runs: before, text: beforeText },
        }
      : null,
    selection: normalizedRange,
  };
}

// ---------------------------------------------------------------------------
// 选区样式查询
// ---------------------------------------------------------------------------

export function getTextStyleAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  fallbackStyle: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
) {
  const plainText = getPlainTextFromRuns(runs);
  const textLength = plainText.length;
  const normalizedRange = normalizeSelectionRange(range, textLength);

  if (
    normalizedRange.start === normalizedRange.end &&
    normalizedRange.start > 0 &&
    plainText[normalizedRange.start - 1] === '\n'
  ) {
    return createLineBreakResetTextStyle(fallbackStyle);
  }

  const lookupOffset = Math.max(
    0,
    Math.min(
      normalizedRange.start === textLength
        ? normalizedRange.start - 1
        : normalizedRange.start,
      textLength - 1,
    ),
  );
  let cursor = 0;

  for (const run of runs) {
    const runEnd = cursor + run.text.length;

    if (lookupOffset >= cursor && lookupOffset < runEnd) {
      return cloneTextStyle(run.style);
    }

    cursor = runEnd;
  }

  return cloneTextStyle(fallbackStyle);
}

export function getToolbarTextStyleAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  fallbackStyle: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
) {
  const baseStyle = getTextStyleAtSelection(runs, range, fallbackStyle);
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);

  if (normalizedRange.start === normalizedRange.end) {
    return baseStyle;
  }

  const { selected } = splitRunsAroundRange(runs, normalizedRange);

  if (!selected.length) {
    return baseStyle;
  }

  const normalizedColor = selected[0]?.style.color?.trim() || undefined;
  const hasUniformColor = selected.every(
    run => (run.style.color?.trim() || undefined) === normalizedColor,
  );

  return {
    ...baseStyle,
    bold: selected.every(run => run.style.bold),
    color: hasUniformColor ? normalizedColor : undefined,
    italic: selected.every(run => run.style.italic),
    subscript: selected.every(run => run.style.subscript),
    superscript: selected.every(run => run.style.superscript),
    strikethrough: selected.every(run => run.style.strikethrough),
    underline: selected.every(run => run.style.underline),
  };
}

export function getInputLayoutTextStyleAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  fallbackStyle: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
) {
  const baseStyle = getTextStyleAtSelection(runs, range, fallbackStyle);
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);

  if (
    normalizedRange.start !== normalizedRange.end ||
    normalizedRange.start < 1
  ) {
    return baseStyle;
  }

  const plainText = getPlainTextFromRuns(runs);

  if (plainText[normalizedRange.start - 1] === '\n') {
    return baseStyle;
  }

  const { before } = splitRunsAroundRange(runs, normalizedRange);
  const nearestRun = before[before.length - 1];

  if (!nearestRun) {
    return baseStyle;
  }

  return cloneTextStyle(nearestRun.style);
}

export function getToolbarInlineColorAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  fallbackStyle: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
) {
  const style =
    range.start === range.end
      ? getInputLayoutTextStyleAtSelection(runs, range, fallbackStyle)
      : getToolbarTextStyleAtSelection(runs, range, fallbackStyle);

  return style.color?.trim() || undefined;
}

// ---------------------------------------------------------------------------
// 链接查询
// ---------------------------------------------------------------------------

export function getLinkAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
): EditorTextLinkDraft | null {
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);

  if (normalizedRange.start !== normalizedRange.end) {
    const { selected } = splitRunsAroundRange(runs, normalizedRange);

    if (selected.length === 1 && selected[0]?.link) {
      return { ...selected[0].link };
    }

    return null;
  }

  const lookupOffset = Math.max(0, normalizedRange.start - 1);

  let cursor = 0;

  for (const run of runs) {
    const runEnd = cursor + run.text.length;

    if (lookupOffset >= cursor && lookupOffset < runEnd) {
      return run.link ? { ...run.link } : null;
    }

    cursor = runEnd;
  }

  return null;
}

export function getLinkRangeAtSelection(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
): EditorTextSelectionRange | null {
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);
  const lookupOffset =
    normalizedRange.start === normalizedRange.end
      ? Math.max(0, normalizedRange.start - 1)
      : normalizedRange.start;

  let cursor = 0;

  for (const run of runs) {
    const runStart = cursor;
    const runEnd = cursor + run.text.length;
    cursor = runEnd;

    if (lookupOffset >= runStart && lookupOffset < runEnd && run.link) {
      /* Scan backward over consecutive runs that share the same URL. */
      let linkStart = runStart;
      const targetLink = run.link;

      for (let i = runs.indexOf(run) - 1; i >= 0; i -= 1) {
        const earlierRun = runs[i];

        if (!sameTextLink(earlierRun?.link, targetLink)) {
          break;
        }

        linkStart -= earlierRun.text.length;
      }

      /* Scan forward. */
      let linkEnd = runEnd;

      for (let i = runs.indexOf(run) + 1; i < runs.length; i += 1) {
        const laterRun = runs[i];

        if (!sameTextLink(laterRun?.link, targetLink)) {
          break;
        }

        linkEnd += laterRun.text.length;
      }

      // 返回真实 link 边界，不要向后多扩 1 位。
      // 上一版的 spacerSuffix (clamp(linkEnd - linkStart - 1, 0, 1) 当 link.text
      // 非空时 +1) 会在 link 末尾紧接非 link run（删除+再输入场景如 Ag|h）时跨过
      // link 边界，把后面的非 link 字符也算进 range —— open drawer 文案错位 +
      // submit 会把后一个非 link 字符也变成 link（破坏 link 不延伸 patch 的语义）。
      // caret 落在 link 末尾继续输入不再归属 link（见 native patch prev-char
      // link attribute skip），这里也无需留「输入余位」。
      return {
        end: clamp(linkEnd, 0, textLength),
        start: clamp(linkStart, 0, textLength),
      };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// 样式应用
// ---------------------------------------------------------------------------

export function applyStyleToTextRuns(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  updater: (style: EditorTextStyle) => EditorTextStyle,
  explicitColor?: boolean,
): EditorTextRun[] {
  const textLength = getPlainTextFromRuns(runs).length;
  let normalizedRange = normalizeSelectionRange(range, textLength);

  // Protected token atomicity: expand range to cover entire protected token runs
  // so they are never partially styled (color/BIUS must apply to the whole token).
  let cursor = 0;

  for (const run of runs) {
    const runStart = cursor;
    const runEnd = cursor + run.text.length;
    cursor = runEnd;

    if (!run.protectedToken) {
      continue;
    }

    const overlaps =
      normalizedRange.start < runEnd && normalizedRange.end > runStart;

    if (overlaps) {
      normalizedRange = {
        end: Math.max(normalizedRange.end, runEnd),
        start: Math.min(normalizedRange.start, runStart),
      };
    }
  }

  const { after, before, selected } = splitRunsAroundRange(
    runs,
    normalizedRange,
  );

  const styled = selected.map(run =>
    updateRunStyle(run, updater(cloneTextStyle(run.style)), explicitColor),
  );

  return normalizeTextRuns([...before, ...styled, ...after]);
}

/**
 * appliedInlineStyle 字段部分更新映射。仅在抽屉 toggle 某个 BIUS 字段时传入,
 * 避免把 `block.style` 的全字段误推为「段落级 applied」。
 *
 * 例：toggle strikethrough 只传 `{ strikethrough: next }` —— bold/italic/underline
 * 在 appliedInlineStyle 里保持原值（pre-typing bold 不被「提升」为抽屉段落级）。
 */
export type AppliedInlineStylePatch = {
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
  underline?: boolean;
};

/** 整块格式按钮的状态：显式 toggle 优先，否则读取所有 runs 的实际统一样式。 */
export function isWholeBlockInlineStyleActive(
  runs: EditorTextRun[],
  textLength: number,
  blockStyle: EditorTextStyle,
  applied: AppliedInlineStylePatch | undefined,
  key: keyof AppliedInlineStylePatch,
): boolean {
  const explicit = applied?.[key];
  if (explicit != null) return explicit;
  return getToolbarTextStyleAtSelection(
    runs,
    { end: textLength, start: 0 },
    blockStyle,
  )[key];
}

/**
 * Format 抽屉（block-level）专用：对**整个 block** 统一套用某项行内样式。
 *
 * 同时更新 `block.style` 与所有 `runs[].style` —— block.style 反映整块
 * 全局样式（抽屉高亮来源），runs 是序列化与只读渲染的真实载体。
 *
 * updater 分别作用于 block.style 和每个 run.style。
 * 修改一个字段时，其他行内格式、颜色与字体尺寸保留各自的原值。
 *
 * 用途：抽屉里 toggle Bold/Italic/Underline/StrikeThrough/Color 时，期望
 * 整段文字都变成同一格式（语义对齐：「Format 是对 block 的 format」）。
 *
 * `appliedInlineStyle` 写法分两种路径，取决于 caller 是否传 `appliedOverride`:
 *
 * - **传 `appliedOverride`**（BIUS toggle 路径）: 只 merge override 里出现的字段到
 *   `block.appliedInlineStyle`; 其它三项保留原值。避免「toggle strike 时把
 *   typing bold 误提升为段落级 applied」。
 * - **不传**（color 路径等）: appliedInlineStyle 保留原值不动。
 *
 * 设计意图：`appliedInlineStyle` 是「抽屉自己显式激活过的字段」语义集,
 * 与「block.style 是 typing 来源」要严格隔离。
 */
export function applyUniformStyleToWholeBlock(
  block: EditorTextBlock,
  updater: (current: EditorTextStyle) => EditorTextStyle,
  appliedOverride?: AppliedInlineStylePatch,
  explicitColor?: boolean,
): EditorTextBlock {
  const nextStyle = updater(block.data.style);

  // appliedInlineStyle: caller 未传 appliedOverride 时保持原值不动;
  // 传了则只 override caller 指定字段。未操作的字段保持未设置，
  // 让工具栏继续从 runs 读取导入文本的真实格式。
  const nextApplied = appliedOverride
    ? {
        ...block.data.appliedInlineStyle,
        ...appliedOverride,
      }
    : block.data.appliedInlineStyle;

  return {
    ...block,
    dirty: true,
    data: {
      ...block.data,
      appliedInlineStyle: nextApplied,
      runs: block.data.runs.map(run =>
        updateRunStyle(run, updater(run.style), explicitColor),
      ),
      style: nextStyle,
    },
  };
}

function updateRunStyle(
  run: EditorTextRun,
  style: EditorTextStyle,
  explicitColor?: boolean,
): EditorTextRun {
  const { colorExplicit: _previous, ...rest } = run;
  const declaredBlack =
    Boolean(style.color) &&
    isDefaultTextColor(style.color) &&
    (explicitColor ?? (run.colorExplicit || style.color !== run.style.color));
  return { ...rest, style, ...(declaredBlack ? { colorExplicit: true } : {}) };
}

// ---------------------------------------------------------------------------
// 链接应用/移除
// ---------------------------------------------------------------------------

export function applyLinkToTextRuns(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  link: EditorTextLinkDraft,
  _fallbackStyle?: EditorTextStyle,
): EditorTextRun[] {
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);
  const { after, before, selected } = splitRunsAroundRange(
    runs,
    normalizedRange,
  );

  const linkKey = link.key ?? createEditorBlockId('link');
  const linked = selected.map(run => ({
    ...run,
    link: { ...link, key: linkKey, text: run.text },
    inlineContainers: run.inlineContainers?.filter(
      wrapper => wrapper.key !== (run.link?.key ?? run.link?.url),
    ),
  }));

  return normalizeTextRuns([...before, ...linked, ...after]);
}

export function removeLinkFromTextRuns(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
): EditorTextRun[] {
  const textLength = getPlainTextFromRuns(runs).length;
  const normalizedRange = normalizeSelectionRange(range, textLength);
  const { after, before, selected } = splitRunsAroundRange(
    runs,
    normalizedRange,
  );

  const unlinked = selected.map(run => ({
    ...run,
    link: null,
    inlineContainers: run.inlineContainers?.filter(
      wrapper => wrapper.key !== (run.link?.key ?? run.link?.url),
    ),
  }));

  return normalizeTextRuns([...before, ...unlinked, ...after]);
}

/**
 * 判断选区内是否有可清除的内联格式。
 * 对比每个 selected run 与 DEFAULT_EDITOR_TEXT_STYLE，
 * 任一 run 的 BIUS / color / fontSize / fontFamily / link 不同就返回 true。
 */
export function hasSelectedRunsFormatting(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  baselineStyle: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
): boolean {
  const { selected } = splitRunsAroundRange(runs, range);
  if (!selected.length) return false;
  const def = baselineStyle;
  return selected.some(
    run =>
      run.style.bold !== def.bold ||
      run.style.italic !== def.italic ||
      run.style.underline !== def.underline ||
      run.style.strikethrough !== def.strikethrough ||
      Boolean(run.style.subscript) !== Boolean(def.subscript) ||
      Boolean(run.style.superscript) !== Boolean(def.superscript) ||
      run.style.backgroundColor != null ||
      (run.style.color != null && run.style.color !== def.color) ||
      (run.style.fontSize != null && run.style.fontSize !== def.fontSize) ||
      (run.style.fontFamily != null &&
        run.style.fontFamily !== def.fontFamily) ||
      run.link != null,
  );
}

// ---------------------------------------------------------------------------
// 文本协调（reconcile）
// ---------------------------------------------------------------------------

function getTextInsertionStyle(
  runs: EditorTextRun[],
  range: EditorTextSelectionRange,
  fallbackStyle: EditorTextStyle,
) {
  const plainText = getPlainTextFromRuns(runs);
  const textLength = plainText.length;
  const normalizedRange = normalizeSelectionRange(range, textLength);
  const position = normalizedRange.start;

  if (position > 0 && plainText[position - 1] === '\n') {
    return createLineBreakResetTextStyle(fallbackStyle);
  }

  let cursor = 0;

  for (let index = 0; index < runs.length; index += 1) {
    const run = runs[index];

    if (!run) {
      continue;
    }

    const runStart = cursor;
    const runEnd = cursor + run.text.length;
    cursor = runEnd;

    if (position > runStart && position < runEnd) {
      return cloneTextStyle(run.style);
    }

    if (run.link && position === runEnd) {
      const nextRun = runs[index + 1];

      if (!sameTextLink(nextRun?.link, run.link)) {
        return cloneTextStyle(fallbackStyle);
      }
    }

    if (run.link && position === runStart) {
      const previousRun = runs[index - 1];

      if (!sameTextLink(previousRun?.link, run.link)) {
        return cloneTextStyle(fallbackStyle);
      }
    }
  }

  const precedingStyle = getInputLayoutTextStyleAtSelection(
    runs,
    normalizedRange,
    fallbackStyle,
  );

  return {
    ...fallbackStyle,
    color: precedingStyle.color ?? fallbackStyle.color,
  };
}

function createInsertedTextRuns(
  insertedText: string,
  insertionStyle: EditorTextStyle,
) {
  if (!insertedText) {
    return [] as EditorTextRun[];
  }

  const resetStyle = createLineBreakResetTextStyle(insertionStyle);
  const nextRuns: EditorTextRun[] = [];
  let currentStyle = cloneTextStyle(insertionStyle);
  let segmentStart = 0;

  for (let index = 0; index < insertedText.length; index += 1) {
    if (insertedText[index] !== '\n') {
      continue;
    }

    nextRuns.push({
      style: cloneTextStyle(currentStyle),
      text: insertedText.slice(segmentStart, index + 1),
    });
    segmentStart = index + 1;
    currentStyle = cloneTextStyle(resetStyle);
  }

  if (segmentStart < insertedText.length) {
    nextRuns.push({
      style: cloneTextStyle(currentStyle),
      text: insertedText.slice(segmentStart),
    });
  }

  return nextRuns;
}

function createInsertedTextRunsFromParsedRuns(
  insertedText: string,
  start: number,
  end: number,
  parsedRuns: EditorTextRun[] | undefined,
  fallbackRuns: EditorTextRun[],
  fallbackStyle: EditorTextStyle,
) {
  if (!parsedRuns || !insertedText) {
    return fallbackRuns;
  }

  const { selected } = splitRunsAroundRange(parsedRuns, { end, start });
  if (getPlainTextFromRuns(selected) !== insertedText) {
    return fallbackRuns;
  }

  const fallbackColor = fallbackStyle.color;
  const shouldUseFallbackColor =
    Boolean(fallbackColor) && !isDefaultTextColor(fallbackColor);

  return selected.map(run => ({
    ...run,
    style: {
      ...run.style,
      // Native HTML may omit the typing color span. Preserve the previous run
      // color in that case, while honoring an explicit color from native HTML.
      color:
        shouldUseFallbackColor && isDefaultTextColor(run.style.color)
          ? fallbackColor
          : run.style.color,
    },
  }));
}

/**
 * 计算 previousText → nextText 的公共 prefix/suffix 长度与插入段文本。
 * reconcileSelectionAfterPlainTextEdit / reconcileTextChangeWithPlainText 共用。
 */
function computePlainTextEditDiff(previousText: string, nextText: string) {
  let prefixLength = 0;

  while (
    prefixLength < previousText.length &&
    prefixLength < nextText.length &&
    previousText[prefixLength] === nextText[prefixLength]
  ) {
    prefixLength += 1;
  }

  let suffixLength = 0;

  while (
    suffixLength < previousText.length - prefixLength &&
    suffixLength < nextText.length - prefixLength &&
    previousText[previousText.length - 1 - suffixLength] ===
      nextText[nextText.length - 1 - suffixLength]
  ) {
    suffixLength += 1;
  }

  const insertedText = nextText.slice(
    prefixLength,
    nextText.length - suffixLength,
  );

  return { insertedText, prefixLength, suffixLength };
}

/**
 * 根據純文本前後差异（prefix/suffix 共同部分），計算「修改後 caret 在 nextText
 * 中的 collapsed 位置」。
 *
 * 用途：onChangeHtml（html path）被處理時，onChangeSelection 可能還沒在 React
 * 端 commit；這時 RState 的 selection 仍是按鍵/粘貼之前的 stale 值。例如
 * 「末尾輸入一個 'h' 後立即按 Enter」 — onChangeHtml 已把 text 從 'Ggg' 推到
 * 'Gggh'，但 selection ref 還是 3（末尾輸入 'h' 之前的 caret 位置）。如果
 * 此時 onKeyPress(Enter) 觸發 split，會用 stale selection=3 把剛輸入的 'h'
 * 切到新行。
 *
 * 本 helper 用 prefix/suffix diff 算出 insertedText 區段，把 caret 推到
 * insertedText 末尾，讓 Enter split 拿到正確的「末尾」selection。
 *
 * - 末尾追加單字元（window: 末尾 1 字）→ caret 推到 nextText.length ✓
 * - 中間刪除 N 字 → caret 推回 removedEnd - N（保持原 caret 鄰近位置）✓
 * - 中間粘貼 → caret 推到 prefixLength + insertedText.length ✓
 * - 文本不變 → 用 collapseSelectionToEnd（回退到 selection.end）
 */
export function reconcileSelectionAfterPlainTextEdit({
  nextText,
  previousSelection,
  previousText,
}: {
  nextText: string;
  previousSelection: EditorTextSelectionRange;
  previousText: string;
}): EditorTextSelectionRange {
  if (nextText === previousText) {
    return collapseSelectionToEnd(previousSelection);
  }

  const { insertedText, prefixLength } = computePlainTextEditDiff(
    previousText,
    nextText,
  );

  return {
    end: prefixLength + insertedText.length,
    start: prefixLength + insertedText.length,
  };
}

export function reconcileTextChangeWithPlainText({
  fallbackStyle,
  nextRuns,
  nextText,
  previousRuns,
  previousSelection,
  previousText,
}: {
  fallbackStyle: EditorTextStyle;
  nextRuns?: EditorTextRun[];
  nextText: string;
  previousRuns: EditorTextRun[];
  previousSelection: EditorTextSelectionRange;
  previousText: string;
}) {
  if (nextText === previousText) {
    return {
      nextSelection: collapseSelectionToEnd(previousSelection),
      nextTypingStyle: cloneTextStyle(fallbackStyle),
      runs: normalizeTextRuns(previousRuns),
    };
  }

  const { insertedText, prefixLength, suffixLength } = computePlainTextEditDiff(
    previousText,
    nextText,
  );

  const removedEnd = previousText.length - suffixLength;
  const insertionStyle =
    previousSelection.start === previousSelection.end
      ? getTextInsertionStyle(previousRuns, previousSelection, fallbackStyle)
      : getTextStyleAtSelection(previousRuns, previousSelection, fallbackStyle);
  const { after, before } = splitRunsAroundRange(previousRuns, {
    end: removedEnd,
    start: prefixLength,
  });
  const fallbackInsertedRuns = createInsertedTextRuns(
    insertedText,
    insertionStyle,
  );
  const insertedRuns = createInsertedTextRunsFromParsedRuns(
    insertedText,
    prefixLength,
    prefixLength + insertedText.length,
    nextRuns,
    fallbackInsertedRuns,
    insertionStyle,
  );
  const runs = normalizeTextRuns([...before, ...insertedRuns, ...after]);
  const nextSelection = {
    end: prefixLength + insertedText.length,
    start: prefixLength + insertedText.length,
  };

  return {
    nextSelection,
    nextTypingStyle: getTextStyleAtSelection(
      runs,
      nextSelection,
      fallbackStyle,
    ),
    runs,
  };
}

export function reconcileTextRunsWithPlainText({
  fallbackStyle,
  nextText,
  previousRuns,
  previousSelection,
  previousText,
}: {
  fallbackStyle: EditorTextStyle;
  nextText: string;
  previousRuns: EditorTextRun[];
  previousSelection: EditorTextSelectionRange;
  previousText: string;
}) {
  return reconcileTextChangeWithPlainText({
    fallbackStyle,
    nextText,
    previousRuns,
    previousSelection,
    previousText,
  }).runs;
}
