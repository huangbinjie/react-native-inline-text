import { Easing } from 'react-native-reanimated';

export function getPosition(
  index: number,
  columns: number,
  itemW: number,
  itemH: number,
  gap: number,
) {
  'worklet';
  return {
    x: (index % columns) * (itemW + gap),
    y: Math.floor(index / columns) * (itemH + gap),
  };
}

/**
 * 像素坐标 → 网格索引（碰撞检测）
 *
 * 传入 item 视觉中心 (x, y)，反算其所在行列。
 * 偏移 itemW/itemH/2 是因为 x/y 是左上角坐标，需要转到中心点才能做对称的边界判定。
 */
export function getOrder(
  x: number,
  y: number,
  columns: number,
  itemW: number,
  itemH: number,
  gap: number,
  maxIndex: number,
) {
  'worklet';
  const stepX = itemW + gap;
  const stepY = itemH + gap;
  const col = Math.max(
    0,
    Math.min(Math.round((x - itemW / 2) / stepX), columns - 1),
  );
  const row = Math.max(0, Math.round((y - itemH / 2) / stepY));
  return Math.min(row * columns + col, maxIndex);
}

export function clampVal(value: number, min: number, max: number) {
  'worklet';
  return Math.max(min, Math.min(value, max));
}

export const MOVE_CONFIG = {
  duration: 250,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
} as const;

export const DEFAULT_DRAG_SCALE = 1.075;

export const SCALE_CONFIG = {
  duration: 200,
  easing: Easing.out(Easing.quad),
} as const;
