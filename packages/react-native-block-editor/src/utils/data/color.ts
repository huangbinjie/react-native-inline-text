/**
 * @author tiancheng-1m
 * @date 2026-10-09
 * @description 颜色透明度工具（对齐 MUI @mui/system colorManipulator 的 alpha）：
 *              给任意颜色（hex #RGB/#RGBA/#RRGGBB/#RRGGBBAA、rgb()/rgba()、
 *              常用 CSS 命名色）设置/覆盖 alpha，返回 `rgba(r, g, b, a)` 字符串。
 *              原色已带 alpha 时直接替换为新值；value 自动钳制到 [0, 1]。
 */
import { clamp } from 'es-toolkit';

type RgbChannels = readonly [number, number, number];

/** 常用 CSS 命名色 → RGB 查表（transparent 按 black 处理，alpha 由入参决定） */
const NAMED_COLOR_RGB: Record<string, RgbChannels> = {
  transparent: [0, 0, 0],
  black: [0, 0, 0],
  white: [255, 255, 255],
  silver: [192, 192, 192],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  red: [255, 0, 0],
  maroon: [128, 0, 0],
  yellow: [255, 255, 0],
  olive: [128, 128, 0],
  lime: [0, 255, 0],
  green: [0, 128, 0],
  aqua: [0, 255, 255],
  cyan: [0, 255, 255],
  teal: [0, 128, 128],
  blue: [0, 0, 255],
  navy: [0, 0, 128],
  fuchsia: [255, 0, 255],
  magenta: [255, 0, 255],
  purple: [128, 0, 128],
};

const HEX_DIGITS_PATTERN = /^[0-9a-f]+$/;
const FUNCTIONAL_RGB_PATTERN = /^rgba?\(([^)]+)\)$/;

/** 解析颜色字符串为 RGB 三通道（忽略原 alpha），无法识别时抛错 */
function parseColorToRgb(color: string): RgbChannels {
  const normalized = color.trim().toLowerCase();

  const named = NAMED_COLOR_RGB[normalized];
  if (named) {
    return named;
  }

  if (normalized.startsWith('#')) {
    const hex = normalized.slice(1);
    if (!HEX_DIGITS_PATTERN.test(hex)) {
      throw new Error(`alpha: unsupported hex color "${color}"`);
    }

    // #RGB / #RGBA 简写按位翻倍展开；#RRGGBBAA 的原 alpha 丢弃（由入参替换）
    const expanded =
      hex.length === 3 || hex.length === 4
        ? hex
            .slice(0, 3)
            .split('')
            .map(char => char + char)
            .join('')
        : hex;

    if (expanded.length !== 6 && expanded.length !== 8) {
      throw new Error(`alpha: unsupported hex color "${color}"`);
    }

    return [
      parseInt(expanded.slice(0, 2), 16),
      parseInt(expanded.slice(2, 4), 16),
      parseInt(expanded.slice(4, 6), 16),
    ];
  }

  const functional = FUNCTIONAL_RGB_PATTERN.exec(normalized);
  if (functional) {
    // 兼容逗号 / 空格 / 斜杠分隔；第 4 段（原 alpha）丢弃。缺段补 NaN 统一走校验
    const parts = functional[1].split(/[\s,/]+/).filter(Boolean);
    const [r = Number.NaN, g = Number.NaN, b = Number.NaN] = parts
      .slice(0, 3)
      .map(Number);

    if (![r, g, b].every(channel => Number.isFinite(channel))) {
      throw new Error(`alpha: unsupported rgb color "${color}"`);
    }

    return [r, g, b];
  }

  throw new Error(`alpha: unsupported color "${color}"`);
}

/**
 * 给颜色设置透明度（对齐 MUI alpha）。
 *
 * @param color 支持 #RGB / #RGBA / #RRGGBB / #RRGGBBAA / rgb() / rgba() / 常用命名色
 * @param value 目标透明度 0–1，越界自动钳制；原色自带 alpha 会被替换
 * @returns `rgba(r, g, b, a)` 字符串
 *
 * @example
 * alpha('#0D0D12', 0.6); // 'rgba(13, 13, 18, 0.6)'
 * alpha('rgba(58, 120, 242, 0.2)', 0.5); // 'rgba(58, 120, 242, 0.5)'（替换原 alpha）
 */
export function alpha(color: string, value: number): string {
  const [r, g, b] = parseColorToRgb(color);
  const clampedValue = clamp(value, 0, 1);

  return `rgba(${r}, ${g}, ${b}, ${clampedValue})`;
}
