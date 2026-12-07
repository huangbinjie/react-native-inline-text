/**
 * useBottomSafeArea - 统一底部安全区域计算 Hook
 *
 * 创建日期：2025-02-03
 * 描述：提供统一的底部安全区域计算逻辑，用于 ScreenContainer 和 AppDrawer
 */
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sizes } from "../themes/appTheme";

export interface UseBottomSafeAreaOptions {
  /** 是否启用安全区域 */
  enabled?: boolean;
  /** 是否限制最大值为 20px */
  limitMax?: boolean;
  /** 是否返回包含 sizes.sm 的完整值 */
  includeSizesSm?: boolean;
}

/**
 * 统一的底部安全区域计算 Hook
 *
 * 计算逻辑：
 * - 当 limitMax=true 时，始终返回 20（最大限制）
 * - 当 limitMax=false 时，返回 Math.max(insets.bottom, includeSizesSm ? sizes.sm : 0)（至少为 0）
 * - 当 enabled=false 时，返回 0
 * - 当 includeSizesSm=true 时，额外加上 sizes.sm (8px)
 */
export function useBottomSafeArea(
  options: UseBottomSafeAreaOptions = {},
): number {
  const { enabled = true, limitMax = true, includeSizesSm = false } = options;

  const insets = useSafeAreaInsets();

  // 计算安全区域值
  // 当 limitMax=true 时，Math.max(Math.min(insets.bottom, 20), 20) 始终为 20
  // 当 limitMax=false 时，Math.max(insets.bottom, 8) 至少为 8
  const safeAreaValue = limitMax
    ? Math.max(Math.min(insets.bottom, 20), 20) // 始终为 20
    : Math.max(insets.bottom, includeSizesSm ? sizes.sm : 0);

  const result = enabled ? safeAreaValue : 0;

  return result;
}
