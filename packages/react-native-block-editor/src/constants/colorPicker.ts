/**
 * @author zhengzhu
 * @date 2026-10-15
 * @description 对齐 web 的默认预设颜色与标准 Material 色板（颜色值复用 Paper MD2Colors）。
 * Web reference: packages/color-picker/src/constant/preset-colors.ts:17-24 +
 * utils/generateColorPalette.ts:1-3; apps/web/src/hooks/color/postPresetColors.ts:1-14.
 */
import { MD2Colors } from 'react-native-paper';

export const COLOR_PICKER_MODE = {
  PALETTE: 'palette',
  CUSTOM: 'custom',
} as const;
export type ColorPickerMode =
  (typeof COLOR_PICKER_MODE)[keyof typeof COLOR_PICKER_MODE];

/** 手机固定9列；平板以32pt为最小色块边长，按抽屉内容实测宽度自适应。 */
export const COLOR_PICKER_GRID = {
  PHONE_COLUMNS: 9,
  MIN_SWATCH_SIZE: 32,
  GAP: 8,
} as const;

const GREY_SHADES = [800, 700, 600, 500, 300, 200, 100] as const;
const COLOR_SHADES = [500, 100, 200, 300, 700, 900] as const;
const COLOR_FAMILIES = [
  'red',
  'orange',
  'pink',
  'yellow',
  'lightGreen',
  'green',
  'blue',
  'indigo',
  'purple',
] as const;

export const COLOR_PICKER_PALETTE = [
  '#000000',
  ...GREY_SHADES.map(shade => MD2Colors[`grey${shade}`].toUpperCase()),
  '#FFFFFF',
  ...COLOR_SHADES.flatMap(shade =>
    COLOR_FAMILIES.map(family => MD2Colors[`${family}${shade}`].toUpperCase()),
  ),
];

export const COLOR_PICKER_PRESETS = [
  '#FFFFFF',
  '#F2F2F6',
  '#110921',
  '#FFEEBE',
  '#B7E2E0',
  '#ECA416',
  '#E8F3FC',
  '#0B99FF',
  '#FFF3D2',
  '#FACA4E',
  '#CB135B',
  '#7132F4',
];
