/**
 * 网格列数 / 项尺寸通用算法（按容器宽度计算）。
 * 迁移自 event/Media/gridUtils.ts（业务目录）→ 通用位置，供 device/useMediaGridLayout 预计算复用。
 */
import { Dimensions } from 'react-native';

import { SCREEN_HORIZONTAL_PADDING } from "../../constants/layout";

import { IS_IPAD } from './useIsTablet';

/** 网格间距（px） */
export const GRID_GAP = 8;

// 基准项边长 = iPhone 3 列时的项尺寸：iPhone 按实际屏宽算，iPad 取标准 iPhone 宽（390）。
// 其他场景项 ≥ 此（接受稍微大，不接受比 iPhone 3 列的项更小）。
const IPHONE_STANDARD_WIDTH = 390;
const iphoneScreenWidth = IS_IPAD
  ? IPHONE_STANDARD_WIDTH
  : Dimensions.get('screen').width;
const MIN_ITEM_SIZE = Math.floor(
  (iphoneScreenWidth - SCREEN_HORIZONTAL_PADDING * 2 - GRID_GAP * 2) / 3,
);
const MIN_COLS = 3;

/**
 * 按使用位置的实际容器宽度计算列数（无上限：iPhone 3 / iPad 弹窗 4-5 / iPad 全屏横屏更多）。
 * 各场景传各自 containerWidth（全屏 = 屏宽 - padding；弹窗 = 弹窗宽），算法统一。
 */
export function getGridCols(containerWidth: number): number {
  const cols = Math.floor(
    (containerWidth + GRID_GAP) / (MIN_ITEM_SIZE + GRID_GAP),
  );
  return Math.max(MIN_COLS, cols);
}

/**
 * 按容器宽度与列数计算每个网格项的边长（正方形）。
 * @param containerWidth 容器可用宽度（需已扣除 padding / iPad inset）
 * @param columns 列数，默认 1
 */
export function gridItemWidth(containerWidth: number, columns = 1) {
  return Math.floor((containerWidth - (columns - 1) * GRID_GAP) / columns);
}
