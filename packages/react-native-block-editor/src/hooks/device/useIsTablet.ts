import { useMemo } from 'react';
import { isTablet as _isTablet } from 'react-native-device-info';

import { IS_IOS } from "../../constants/platform";

/**
 * 同步返回设备是否为 iPad / 平板。
 *
 * - `isTablet()` 是 `react-native-device-info` v15+ 提供的同步 API
 * - 用 `useMemo` 冻结结果，避免每次 render 重新调用 native bridge
 * - 调用失败（如 Android 模拟器无设备信息）回退 `false`
 *
 * 调用约定：
 * - React 组件用 `useIsTablet()`（响应设备状态）
 * - 模块顶层 / 静态工厂用 `IS_IPAD`（同步常量）
 */
export const useIsTablet = (): boolean => {
  return useMemo(() => {
    try {
      return Boolean(_isTablet());
    } catch {
      return false;
    }
  }, []);
};

/** 模块级只读常量：iPad = iOS + isTablet() */
export const IS_IPAD: boolean = IS_IOS && Boolean(_isTablet());
