/**
 * Shared Web-compatible media dimensions for editing and reading.
 * @author Bin Huang
 * @date 2026-10-08
 */
import { isNumber, isString } from 'es-toolkit';

export interface MediaDimensions {
  baseWidth?: number | string;
  baseHeight?: number | string;
  width?: number | string;
  height?: number | string;
}

const PERCENT_SCALE = 100;

function positiveNumber(value: unknown): number | undefined {
  let number = NaN;
  if (isNumber(value)) number = value;
  if (isString(value)) number = Number.parseFloat(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

export function resolveMediaDisplayWidth(
  value: number | string | undefined,
  containerWidth: number,
) {
  const parsed = positiveNumber(value);
  if (parsed === undefined) return containerWidth;
  return isString(value) && value.trim().endsWith('%')
    ? (containerWidth * Math.min(parsed, PERCENT_SCALE)) / PERCENT_SCALE
    : Math.min(parsed, containerWidth);
}

export function resolveMediaDisplayDimensions(
  dimensions: MediaDimensions,
  containerWidth: number,
  fallbackHeightRatio = 0.62,
) {
  const baseWidth = positiveNumber(dimensions.baseWidth);
  const baseHeight = positiveNumber(dimensions.baseHeight);
  const heightRatio =
    baseWidth && baseHeight ? baseHeight / baseWidth : fallbackHeightRatio;
  const width = resolveMediaDisplayWidth(dimensions.width, containerWidth);
  const heightValue = dimensions.height;
  const heightNumber = positiveNumber(heightValue);

  // Web: apps/web-common/components-ui/lexical/nodes/hooks/
  // calculatePixelDimensions.ts:25-37 and
  // useDecoratorNodeContainerDimensions.ts:48-70 (origin/release).
  // Percent height scales against container width, independently of width%.
  const height =
    isString(heightValue) && heightValue.trim().endsWith('%') && heightNumber
      ? (containerWidth * heightRatio * heightNumber) / PERCENT_SCALE
      : (heightNumber ?? width * heightRatio);
  return { width, height };
}
