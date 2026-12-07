/**
 * @author DeepSeek <assistant@deepseek.com>
 * @date 2026-11-05
 * @description DropdownMenu 自动宽度浮层的宽度解算 hook：Portal 级隐藏测量层实测内容宽
 *              （DropdownPanel.showMeasureLayer onLayout 上报），按定位 maxWidth clamp 后产出
 *              显式 panelWidth，从 DropdownMenu.tsx 拆出，行为不变。
 *
 *              背景（2026-11-05 真机复证重做）：ScrollView 是 overflow scroll 容器，Yoga
 *              不向上传播 intrinsic 宽（CSS §4.5 scroll 容器 auto-min = 0），自动宽度
 *              浮层靠子内容「自动撑大」不可行——面板恒塌 styles.dropdown 的 minWidth 120
 *              地板、长标题截断（此前只改 copyWrapper 样式的修复在真机无效，Jest 无
 *              Yoga 布局未暴露），故必须显式测量。
 */
import { useMemoizedFn } from 'ahooks';
import { useMemo, useState } from 'react';

interface UseDropdownPanelWidthParams {
  /** 是否自动宽度浮层（三态契约的左/右对齐态；定宽面板不参与测量与 width 下发） */
  isAutoWidthPanel: boolean;
  /**
   * 定位解算的宽度上限（computeDropdownPosition 的 maxWidth；undefined = 无上限）。
   * ≤ 0（trigger 贴边界）由调用方归一为 undefined，面板落 styles.dropdown 的
   * minWidth 120 地板 + 定位 maxWidth 收口。
   */
  maxWidthCap?: number;
}

export function useDropdownPanelWidth({
  isAutoWidthPanel,
  maxWidthCap,
}: UseDropdownPanelWidthParams) {
  /** 测量层上报的最新内容宽（ceil 取整避亚像素）；items 变化时重新测量。 */
  const [contentWidth, setContentWidth] = useState<number | null>(null);
  const handleContentMeasure = useMemoizedFn((width: number) => {
    const next = Math.ceil(width);
    if (next <= 0) {
      return;
    }

    setContentWidth(next);
  });
  /**
   * 显式面板宽 = min(定位 maxWidth, 内容实测宽)。maxWidth ≤ 0（trigger 贴边界）
   * 与未测量首帧（contentWidth 为 0）都不注入 width，面板落 styles.dropdown 的
   * minWidth 120 地板 + 定位 maxWidth 收口；定宽面板不参与。
   */
  const panelWidth = useMemo(() => {
    if (!isAutoWidthPanel) {
      return undefined;
    }

    const cap = maxWidthCap ?? Number.POSITIVE_INFINITY;
    const width = Math.min(cap, contentWidth ?? 0);
    return width > 0 ? width : undefined;
  }, [contentWidth, isAutoWidthPanel, maxWidthCap]);

  return { panelWidth, onContentMeasure: handleContentMeasure };
}
