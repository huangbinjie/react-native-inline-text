/**
 * text/constants — 文本块专属常量。
 *
 * 文本尺寸预设、对齐选项、颜色选项、字族选项等。
 * 通用工具栏常量留在 edit/constants；媒体默认值由外部媒体工厂拥有。
 */
import {
  EDITOR_BODY_FONT_SIZE,
  EDITOR_BODY_LINE_HEIGHT,
} from '../../constants';
import { MONOSPACED_FONT } from '../fonts/fontRuntime';
import type {
  EditorTextAlign,
  EditorTextFontFamily,
  EditorTextSize,
  EditorTextStyle,
} from './types';

export const DEFAULT_EDITOR_TEXT_STYLE: EditorTextStyle = {
  align: 'left',
  bold: false,
  fontFamily: 'system',
  fontSize: EDITOR_BODY_FONT_SIZE,
  italic: false,
  lineHeight: EDITOR_BODY_LINE_HEIGHT,
  size: 'md',
  subscript: false,
  superscript: false,
  strikethrough: false,
  underline: false,
};

/** EnrichedTextInput 与文本块外壳共用的单行最小高度。 */
export const EDITOR_TEXT_INPUT_MIN_HEIGHT = 28;

export const TEXT_SIZE_PRESETS: Record<
  EditorTextSize,
  { fontSize: number; label: string; lineHeight: number }
> = {
  sm: {
    fontSize: 16,
    label: 'S',
    lineHeight: 24,
  },
  md: {
    fontSize: 18,
    label: 'M',
    lineHeight: 28,
  },
  lg: {
    fontSize: 24,
    label: 'L',
    lineHeight: 34,
  },
};

export const TEXT_ALIGN_OPTIONS: Array<{
  label: string;
  value: EditorTextAlign;
}> = [
  { label: 'L', value: 'left' },
  { label: 'C', value: 'center' },
  { label: 'R', value: 'right' },
];

export const TEXT_COLOR_OPTIONS = [
  { label: 'Default', value: '' },
  { label: 'Pink', value: '#e91e63' },
  { label: 'Blue', value: '#285EE7' },
  { label: 'Green', value: '#419D5E' },
  { label: 'Orange', value: '#FF9A00' },
  { label: 'Black', value: '#000000' },
] as const;

/**
 * Color Palette — 抽屉里"色板"分组的固定颜色集。
 *
 * 与 web (`packages/color-picker/src/constant/preset-colors.ts`) 一致：
 * 黑/灰/白后接 9 个色族（每种取 [500, 100, 200, 300, 700, 900] 级别）。
 * 共 65 色。
 */
export const TEXT_COLOR_PALETTE = [
  '#000000',
  '#424242',
  '#616161',
  '#757575',
  '#9E9E9E',
  '#E0E0E0',
  '#EEEEEE',
  '#F5F5F5',
  '#FFFFFF',
  // Red
  '#FF253F',
  '#FFD9E0',
  '#FD929F',
  '#FF687A',
  '#E71D35',
  '#BF1045',
  // Orange
  '#FF9A00',
  '#FFE2B4',
  '#FFCE82',
  '#FEB84D',
  '#F67E00',
  '#E75403',
  // Pink
  '#E91E63',
  '#F8BBD0',
  '#F48FB1',
  '#F06292',
  '#C2185B',
  '#880E4F',
  // Yellow
  '#FFEB3B',
  '#FFF9C4',
  '#FFF59D',
  '#FFF176',
  '#FBC02D',
  '#F57F17',
  // Light Green
  '#8BC34A',
  '#DCEDC8',
  '#C5E1A5',
  '#AED581',
  '#689F38',
  '#33691E',
  // Green
  '#419D5E',
  '#CBE7D5',
  '#A3D7B6',
  '#88C29C',
  '#27813B',
  '#0B5612',
  // Blue
  '#285EE7',
  '#CADCFF',
  '#9DB6FF',
  '#7495FE',
  '#1B4BCF',
  '#002BAB',
  // Indigo
  '#3F51B5',
  '#C5CAE9',
  '#9FA8DA',
  '#7986CB',
  '#303F9F',
  '#1A237E',
  // Purple
  '#9C27B0',
  '#E1BEE7',
  '#CE93D8',
  '#BA68C8',
  '#7B1FA2',
  '#4A148C',
] as const;

/**
 * Recent colors 抽屉分组的最大保留数量。最近使用的颜色按 LRU 顺序排前，
 * 用户每次提交颜色（非"remove color"）会推入失败/重复 → 自动去重。
 */
export const MAX_RECENT_TEXT_COLORS = 8;

export const TEXT_FONT_OPTIONS: Array<{
  cssValue?: string;
  label: string;
  nativeFontFamily?: string;
  value: EditorTextFontFamily;
}> = [
  { label: 'Sys', value: 'system' },
  {
    cssValue: 'serif',
    label: 'Ser',
    nativeFontFamily: 'serif',
    value: 'serif',
  },
  {
    cssValue: 'monospace',
    label: 'Mono',
    nativeFontFamily: MONOSPACED_FONT,
    value: 'mono',
  },
];
