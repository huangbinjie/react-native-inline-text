/**
 * editor-widgets/text/listMarkers — 列表 marker 派生工具（view 编辑共用）。
 *
 * marker 规则对齐 web katana-web（bullet 三符号循环 / number 五格式循环），
 * 只由 (listType, depth, 序号) 决定，与父链列表类型无关 ——
 * 嵌套在 bullet 第二层的 number list 直接显示 A. 而不是 1.
 *
 * @author 黄斌杰
 * @date 2026-08-19
 * @description bullet 层级循环 •◦▪ / number 层级循环 1.A.a.I.i，层级不设上限
 */

/** 无序列表符号，按层级 mod 3 循环（depth 1 起算）。 */
const UNORDERED_MARKERS = ['•', '◦', '▪'] as const;

/** view 嵌套 list 每层额外的行缩进。 */
export const LIST_LEVEL_INDENT_PX = 24 as const;

export function getListRowIndent(level: number): number {
  return (
    Math.max(0, Math.floor(Number.isFinite(level) ? level : 0)) *
    LIST_LEVEL_INDENT_PX
  );
}

/** 有序列表格式数：5 种循环后回到 decimal。 */
const ORDERED_FORMAT_CYCLE = 5;

/** 编辑态 listLevel / wire indent（均为 0 起算）对应的 marker depth（1 起算）。 */
export function getListMarkerDepth(
  listLevel?: number,
  fallbackIndent?: number,
): number {
  const level = listLevel ?? fallbackIndent ?? 0;

  return Math.max(1, Math.floor(Number.isFinite(level) ? level : 0) + 1);
}

/** marker 列宽估算，与编辑态 TextWidget 的等宽 marker 字体保持一致。 */
export function getListMarkerColumnWidth(marker: string): number {
  return Math.max(28, Math.ceil(marker.length * 14 * 0.6 + 8 + 2));
}

/**
 * 有序列表数字转罗马数字（1 → I、4 → IV、9 → IX；lowercase 用于 i/v/x）。
 * 仅覆盖常规位数（1-3999），超出回退阿拉伯数字防止 marker 爆宽。
 */
function toRoman(value: number, lowercase = false): string {
  if (!Number.isInteger(value) || value <= 0 || value >= 4000) {
    return `${value}`;
  }

  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let remaining = value;
  let result = '';

  for (const [num, roman] of table) {
    while (remaining >= num) {
      result += roman;
      remaining -= num;
    }
  }

  return lowercase ? result.toLowerCase() : result;
}

/**
 * 有序列表数字转字母（1 → A、26 → Z、27 → AA，类 Excel 列号），
 * 与 CSS list-style-type: upper-alpha / lower-alpha 行为一致。
 */
function toAlpha(value: number, lowercase = false): string {
  if (!Number.isInteger(value) || value <= 0) {
    return `${value}`;
  }

  let remaining = value;
  let result = '';

  while (remaining > 0) {
    const remainder = (remaining - 1) % 26;

    result = String.fromCharCode(65 + remainder) + result;
    remaining = Math.floor((remaining - 1) / 26);
  }

  return lowercase ? result.toLowerCase() : result;
}

/** 无序列表 marker：• → ◦ → ▪ → • …（按层级 mod 3 循环）。 */
export function getUnorderedListMarker(depth: number): string {
  return (
    UNORDERED_MARKERS[(Math.max(depth, 1) - 1) % UNORDERED_MARKERS.length] ??
    '•'
  );
}

/**
 * 有序列表 marker，按层级取格式（depth 从 1 起算，越界 clamp）：
 *
 * - depth 1 → `1.` decimal
 * - depth 2 → `A.` upper-alpha
 * - depth 3 → `a.` lower-alpha
 * - depth 4 → `I.` upper-roman
 * - depth 5 → `i.` lower-roman
 * - depth 6+ → 循环回 `1.`（层级不设上限）
 */
export function formatOrderedListMarker(depth: number, value: number): string {
  const formatIndex = (Math.max(depth, 1) - 1) % ORDERED_FORMAT_CYCLE;

  switch (formatIndex) {
    case 0:
      return `${value}.`;
    case 1:
      return `${toAlpha(value)}.`;
    case 2:
      return `${toAlpha(value, true)}.`;
    case 3:
      return `${toRoman(value)}.`;
    default:
      return `${toRoman(value, true)}.`;
  }
}
