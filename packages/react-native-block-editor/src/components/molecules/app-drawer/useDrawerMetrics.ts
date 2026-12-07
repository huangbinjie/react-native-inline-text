/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉尺寸/设备派生量（自 AppDrawer.tsx 拆出，行为不变）：高度与最小高度解析、
 *              宽屏（medium+）默认 modal、footer 底部安全边距、内容区底部 inset、非 modal 左右内缩、
 *              modal 默认宽度。这些值由 AppDrawer 分发给开关动画 / 下拉手势 / body / footer / 外壳。
 */
import { useWindowDimensions } from 'react-native';

import { useIpadOverlayModalWidth } from "../../../hooks/device/useIpadOverlayModalWidth";
import { useResponsiveState } from "../../../hooks/device/useResponsiveState";
import { useScreenHorizontalPadding } from "../../../hooks/device/useScreenHorizontalPadding";
import { useBottomSafeArea } from "../../../hooks/useBottomSafeArea";
import { usePercentScreenHeight } from "../../../hooks/usePercentScreenHeight";
import { sizes } from "../../../themes/appTheme";

export interface UseDrawerMetricsOptions {
  /** 弹出位置（top 时高度解析按顶部安全区扣除） */
  placement: 'bottom' | 'top';
  /** 固定高度（数字 = 像素，`${number}%` = 屏高百分比，null = 自适应内容高度） */
  height: number | `${number}%` | null | undefined;
  /** 最小高度（数字 = 像素，`${number}%` = 屏高百分比） */
  minHeight?: number | `${number}%`;
  /** 最大高度比例（未传时按渲染宽度取默认：medium+ 65%，small 85%） */
  maxHeightPercentage?: number;
  /** modal prop（未传时宽屏 medium+ 默认启用） */
  modal?: boolean;
}

export interface DrawerMetrics {
  /** 屏幕高（开关动画位移目标 / 下拉关闭动画目标） */
  screenHeight: number;
  /** 解析后的抽屉高度（null = 自适应） */
  computedHeight: number | null;
  /** 解析后的最小高度（null = 不设下限） */
  computedMinHeight: number | null;
  /** 最大高度比例（medium+ 65%，small 85%；显式传值覆盖） */
  maxHeightPercentage: number;
  /** 是否 modal 弹窗模式（宽屏 medium+ 默认启用） */
  modal: boolean;
  /** footer 底部内边距（modal = sizes.md；贴底抽屉 = 底部安全区） */
  footerBottomPadding: number;
  /** 内容区底部设备安全区（纯 inset，不含 sm 下限；基础间距 sizes.md 由 body 另加） */
  contentBottomInset: number;
  /** 非 modal 浮层左右内缩（仅宽屏 medium+ 非 0） */
  horizontalInset: number;
  /** modal 弹窗默认宽度（调用方显式传 width 时被覆盖） */
  modalWidth: number | undefined;
}

export function useDrawerMetrics({
  placement,
  height,
  minHeight,
  maxHeightPercentage: maxHeightPercentageProp,
  modal: modalProp,
}: UseDrawerMetricsOptions): DrawerMetrics {
  const { height: screenHeight } = useWindowDimensions();
  const computedHeight = usePercentScreenHeight(height ?? null, {
    safeArea: placement === 'top' ? 'top' : 'bottom',
  });
  const computedMinHeight = usePercentScreenHeight(minHeight ?? null, {
    safeArea: placement === 'top' ? 'top' : 'bottom',
  });

  const { isWideLayout } = useResponsiveState();
  // 宽屏（medium+：Duo 展开 / iPad 纵横屏）默认高度上限 65%，small 保持 85%
  const defaultMaxHeight = isWideLayout ? 0.65 : 0.85;
  const maxHeightPercentage = maxHeightPercentageProp ?? defaultMaxHeight;
  // 宽屏（medium+）默认启用模态对话框模式
  const modal = modalProp ?? isWideLayout;

  // Footer 底部边距：底部抽屉（非 modal）贴屏底 → 取底部安全区避开 home indicator；
  // modal 弹窗居中悬浮、不贴屏底 → 无需安全边距，仅 sizes.md 基础内边距（圆角 20 的一半，
  // 避免按钮被底部圆角裁剪，对比 iPhone 安全区 ~34px 视觉协调）
  const footerSafePadding = useBottomSafeArea({
    enabled: !modal,
    limitMax: false,
    includeSizesSm: true,
  });
  const footerBottomPadding = modal ? sizes.md : footerSafePadding;
  // 内容区底部设备安全区（纯 inset，不含 sm 下限；下方再加基础间距 sizes.md）
  const contentBottomInset = useBottomSafeArea({
    enabled: placement === 'bottom',
    limitMax: false,
    includeSizesSm: false,
  });

  // 非 modal 浮层左右内缩：仅宽屏 medium+（Duo 展开 / iPad，底部抽屉两侧内缩）；small 底部
  // 抽屉满宽贴底，仅靠内容层 paddingHorizontal(sizes.md=16) 留内边距（贴底抽屉 ≠ 居中弹窗）
  const screenHorizontalPadding = useScreenHorizontalPadding();
  const horizontalInset = isWideLayout ? screenHorizontalPadding : 0;
  const ipadModalWidth = useIpadOverlayModalWidth();
  // 模态弹框宽度：屏幕宽度减去两侧 inset，拉满剩余空间
  const modalWidth = modal ? ipadModalWidth : undefined;

  return {
    screenHeight,
    computedHeight,
    computedMinHeight,
    maxHeightPercentage,
    modal,
    footerBottomPadding,
    contentBottomInset,
    horizontalInset,
    modalWidth,
  };
}
