/**
 * editor/utils/colors — 文本色相关归一化工具。
 *
 * 与 CSS / RN 颜色解析的复杂度隔离，提供判断色值是否等价于编辑器默认文本色等
 * 归一化能力。供编辑态工具栏 active 判定、drawer 初始值等使用。
 *
 * Source-of-truth 在此文件。
 */
import { type ColorValue, processColor } from 'react-native';

import { colors } from "../../../../themes/appTheme";

const DEFAULT_TEXT_COLOR_OVERRIDES = new Set([
  '#000',
  '#000000',
  '#000000ff',
  String(colors.shades[900]).toLowerCase(),
]);

/**
 * 判断给定 color 是否等价于编辑器默认文本色（`DEFAULT_PARAGRAPH_TEXT_STYLE.color`,
 * 即 `colors.shades[900]` = `#000`）。
 *
 * 反序列化时所有未在 backend JSON 中显式声明 color 的 run 都会从默认样式
 * 继承 `#000`。为让颜色按钮在选中普通文本时正确呈现"未设色"状态，需要把
 * 这种继承下来、与默认色一致的 color 视作等价于未设色。
 *
 * 比较 3/6/8 位 hex 表示（`#000` / `#000000` / `#000000ff`）和 shades[900]
 * 实际值（可能配置为别的），归一化（trim + lower-case）后比对。
 */
export function isDefaultTextColor(color: string | undefined | null): boolean {
  if (!color) {
    return true;
  }

  return DEFAULT_TEXT_COLOR_OVERRIDES.has(color.trim().toLowerCase());
}

/** Convert React Native's processed ARGB into the native text library's RGBA hex. */
export function toNativeColor(color: ColorValue | undefined) {
  const argb = processColor(color);
  if (typeof argb !== 'number') return undefined;
  const hex = (argb >>> 0).toString(16).padStart(8, '0');
  const alpha = hex.slice(0, 2);
  return `#${hex.slice(2)}${alpha === 'ff' ? '' : alpha}`;
}
