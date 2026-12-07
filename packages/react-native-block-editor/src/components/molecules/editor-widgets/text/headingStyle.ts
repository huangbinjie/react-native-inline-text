/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default heading style transitions and feedback normalization.
 */
import { isNumber } from 'es-toolkit';

import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";
import type { EditorTextHeadingTag } from "./types";
import { DEFAULT_PARAGRAPH_TEXT_STYLE } from "../../editor/constants";
import type { EditorTextRun } from "../../editor/edit/types";

const PARAGRAPH_FONT_SIZE = DEFAULT_PARAGRAPH_TEXT_STYLE.fontSize ?? 14;
const PARAGRAPH_LINE_HEIGHT = DEFAULT_PARAGRAPH_TEXT_STYLE.lineHeight ?? 20;

// (fontSize, lineHeight) 二元组集合，取自 HEADING_TEXT_STYLE_MAP 每项的预设值。
// 出-now-heading 残留判定：iOS toggleH1/H2/... 退出时，inline run 残留的
// 永远是「预设字号 + 预设行高」的成对组合（例如 h1 残留 = 30/42，不会是 30/20）。
// 用二元组判断，能在「heading 残留」与「web 下发的纯自定义字号（例如 1.875rem=30px
// 配段落默认 lineHeight=20）」之间精准区分，避免把合法段落字号误清成 14。
const HEADING_FONT_SIZE_LINE_HEIGHT_PAIRS = new Set([
  ...Object.values(HEADING_TEXT_STYLE_MAP).map(
    style => `${style.fontSize}/${style.lineHeight}`,
  ),
  '17/26', // H4 in older App documents.
]);

/**
 * 判断 run.style 的 (fontSize, lineHeight) 二元组是否命中 HEADING_TEXT_STYLE_MAP
 * 任一项的预设——即 iOS toggleH1/H2/... 退出时常见的「预设字号 + 预设行高」残留。
 *
 * 命中时调用方把 fontSize / lineHeight 都回落到 PARAGRAPH 默认，并同步清 bold；
 * 不命中（例如 web 下发的 30px 配段落默认 lineHeight=20）则一律保留，支持段落级
 * 自定义字号在 React state 里稳定 round-trip，不被 onChangeHtml 回流误清成 14。
 */
function isHeadingResiduePair(
  currentFontSize: number | undefined,
  currentLineHeight: number | undefined,
): boolean {
  if (!isNumber(currentFontSize) || !isNumber(currentLineHeight)) {
    return false;
  }

  if (
    currentFontSize === PARAGRAPH_FONT_SIZE &&
    currentLineHeight === PARAGRAPH_LINE_HEIGHT
  ) {
    // 已经是 paragraph 默认值，无需回落
    return false;
  }

  return HEADING_FONT_SIZE_LINE_HEIGHT_PAIRS.has(
    `${currentFontSize}/${currentLineHeight}`,
  );
}

/**
 * 把目标 heading 的样式合到现有 runs（用于乐观更新：applyBlockHeading）。
 *
 * **前进 heading**（nextHeading = 'h1' | 'h2' | ...）：强制覆盖 bold=true、
 * fontSize / lineHeight 取自 HEADING_TEXT_STYLE_MAP[nextHeading]。
 *
 * **退出 heading**（nextHeading = null）：iOS toggleH1 退出时只切 inline font-weight,
 * inline lineHeight（来自原 heading）保留 —— 字重加粗、行距偏高。这里显式把
 * bold 置 false、fontSize/lineHeight 回落 paragraph，与 onChangeHtml 防御同步覆盖。
 */
export function applyHeadingStyleToRuns(
  runs: readonly EditorTextRun[],
  nextHeading: EditorTextHeadingTag | null,
): EditorTextRun[] {
  const headingMap = nextHeading
    ? HEADING_TEXT_STYLE_MAP[nextHeading]
    : undefined;

  return runs.map(run => {
    if (headingMap) {
      return {
        ...run,
        style: {
          ...run.style,
          bold: true,
          fontWeight: undefined,
          fontSize: headingMap.fontSize as number,
          lineHeight: headingMap.lineHeight as number,
        },
      };
    }

    // 退出 heading：iOS 残留的 fontSize/lineHeight 是「预设字号+预设行高」二元组，
    // 用 `isHeadingResiduePair` 精准识别。命中时才同步回落 + 清 bold，避免把段落
    // 用户加粗误清（极少见，但 h1 块里如有用户手动 `<b>` 加粗的一段，退出 heading
    // 时它也应保持加粗）。与 `normalizeRunsByEffectiveHeading` 同语义。
    const hadHeadingResidue = isHeadingResiduePair(
      run.style.fontSize,
      run.style.lineHeight,
    );

    return {
      ...run,
      style: {
        ...run.style,
        bold: hadHeadingResidue ? false : run.style.bold,
        fontSize: hadHeadingResidue ? PARAGRAPH_FONT_SIZE : run.style.fontSize,
        lineHeight: hadHeadingResidue
          ? PARAGRAPH_LINE_HEIGHT
          : run.style.lineHeight,
      },
    };
  });
}

export { applyHeadingToSourceNode } from './headingSource';
