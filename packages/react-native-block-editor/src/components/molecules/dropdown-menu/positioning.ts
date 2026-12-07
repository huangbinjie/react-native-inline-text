/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的浮层定位纯函数（朝向计算 computeShowAbove / 浮层 style 解算
 *              computeDropdownPosition），从 DropdownMenu.tsx 拆出，行为不变。
 *
 *              2026-10-26 宿主容器定位：computeDropdownPosition 增加可选 containerRect
 *              （宿主表面窗口矩形——中/大屏窗口模式抽屉与弹窗的左右边距即弹层边界），
 *              提供时横向留白/居中/贴边都在容器内解算，浮层不溢出宿主（DropdownMenu 经
 *              OverlaySurfaceContext 传入）；缺省整窗定位，各分支与整窗路径逐值等价
 *              （见函数内注释）。
 */
import { isNumber } from 'es-toolkit';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { IPAD_CONTENT_INSET, IPAD_CONTENT_MAX_WIDTH } from "../../../constants/layout";

import { DROPDOWN_GAP, HORIZONTAL_MARGIN } from './constants';
import type { DropdownMenuProps, TriggerRect } from './types';

/**
 * 纯函数 placement 计算，被 `showAbove` useMemo 和 measureTrigger 异步回调共享。
 * 在 measureInWindow 回调里同步算出 placement 以锁住 enter 时刻的朝向，避免
 * useEffect 内 setState 触发 cascading render lint 报错。
 */
export function computeShowAbove(
  rect: TriggerRect | null,
  placement: 'auto' | 'top' | 'bottom',
  availableSpaceAbove: number,
  availableSpaceBelow: number,
): boolean {
  if (!rect) {
    return false;
  }

  if (placement === 'top') {
    return true;
  }

  if (placement === 'bottom') {
    return false;
  }

  if (availableSpaceBelow <= 0) {
    return availableSpaceAbove > 0;
  }

  if (availableSpaceAbove <= 0) {
    return false;
  }

  return availableSpaceAbove > availableSpaceBelow;
}

interface ComputeDropdownPositionParams {
  contentStyle?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  lockedShowAbove: boolean;
  matchTriggerWidth?: boolean;
  horizontalAlignment?: DropdownMenuProps['horizontalAlignment'];
  maxWidth?: number;
  rect: TriggerRect | null;
  /**
   * 定位宿主容器的窗口矩形（宿主内场景 = OverlaySurfaceContext 量得的宿主表面矩形，
   * 如窗口模式抽屉/弹窗表面）：提供时浮层水平/宽度基准从整窗换成该容器——留白、居中、
   * 贴边都在宿主边界内解算，浮层跟随宿主定位、不溢出到宿主外（2026-10-26 用户反馈）。
   * 缺省按整窗定位（历史行为）。
   */
  containerRect?: TriggerRect | null;
  screenHeight: number;
  screenWidth: number;
}

/**
 * 浮层 style 解算：未测量到 trigger 时返回空样式（消费方据此不渲染浮层位置）；
 * 否则给出「绝对定位 + 纵向贴 trigger 上/下 + 横向三态宽度」的解：
 * ① 左对齐（trigger 在容器左半）= 菜单左边贴 **trigger 左边**、向右按内容撑大；
 * ② 右对齐（trigger 在容器右半）= 菜单右边贴 **trigger 右边**、向左按内容撑大——
 *    弹窗/抽屉宿主内的右侧 trigger 菜单贴 trigger 展开，不外逃宿主；
 * ③ fullWidth = 容器宽 − 双边距、容器内居中。
 * ①②宽度由内容 intrinsic 撑大（styles.copyWrapper / customContentWrapper 契约），
 * maxWidth 取「容器宽 − 双边距」与「锚点到远端边界」的较小者——长内容贴界截断、
 * 永不溢出容器；matchTriggerWidth / 显式 contentStyle.width 维持各自定宽锚定。
 * 锚点恒为窗口坐标，DropdownPanel 渲染前换算到实际 Portal 的局部坐标；横向在传入
 * containerRect 时钳制在容器边界内。
 * 显式 horizontalAlignment 覆盖自动选边，仍保留内容实测宽度和宿主边界钳制。
 */
export function computeDropdownPosition({
  contentStyle,
  fullWidth,
  lockedShowAbove,
  matchTriggerWidth,
  horizontalAlignment,
  maxWidth,
  rect,
  containerRect,
  screenHeight,
  screenWidth,
}: ComputeDropdownPositionParams): ViewStyle {
  if (!rect) return {};
  const vertical: ViewStyle = lockedShowAbove
    ? { bottom: screenHeight - rect.y + DROPDOWN_GAP }
    : { top: rect.y + rect.height + DROPDOWN_GAP };
  // 定位容器：抽屉内 = 抽屉表面矩形（跟随宿主）；否则整窗（containerX=0 / 全屏宽，历史行为）
  const containerX = containerRect?.x ?? 0;
  const containerWidth = containerRect?.width ?? screenWidth;
  const containerCenter = containerX + containerWidth / 2;
  // iPad 断点策略：整窗时窄屏用 16px 边距，宽屏(≥740)用 IPAD_CONTENT_INSET(64px) 作为两侧留白；
  // 抽屉宿主内恒用 16px——抽屉内容层 padding 即 16，64px 会在窄 modal 抽屉里吃掉过多宽度
  const isWideScreen = screenWidth >= 740;
  let dropdownMargin = HORIZONTAL_MARGIN;

  if (containerRect == null && isWideScreen) {
    dropdownMargin = IPAD_CONTENT_INSET;
  }

  const dropdownMaxWidth = Math.min(
    IPAD_CONTENT_MAX_WIDTH,
    containerWidth - dropdownMargin * 2,
  );
  // 容器内左右可落位边界（窗口坐标）
  const boundLeft = containerX + dropdownMargin;
  const boundRight = containerX + containerWidth - dropdownMargin;
  const fullWidthWidth =
    maxWidth != null ? Math.min(dropdownMaxWidth, maxWidth) : dropdownMaxWidth;
  const flattenedContentStyle = StyleSheet.flatten(contentStyle);
  const contentWidth = isNumber(flattenedContentStyle?.width)
    ? flattenedContentStyle.width
    : undefined;

  let horizontal: ViewStyle;
  if (fullWidth) {
    // 容器内居中（整窗时与「屏宽居中」同解）；宽不足时钳在左边界
    horizontal = {
      width: fullWidthWidth,
      left: Math.max(
        boundLeft,
        containerX + (containerWidth - fullWidthWidth) / 2,
      ),
    };
  } else if (matchTriggerWidth) {
    const width = Math.min(rect.width, dropdownMaxWidth);
    const maxLeft = Math.max(boundLeft, boundRight - width);
    horizontal = {
      left: Math.max(boundLeft, Math.min(rect.x, maxLeft)),
      width,
    };
  } else if (contentWidth != null) {
    const width = Math.min(contentWidth, dropdownMaxWidth);
    const maxLeft = Math.max(boundLeft, boundRight - width);
    const anchoredLeft =
      horizontalAlignment === 'end' ? rect.x + rect.width - width : rect.x;
    horizontal = {
      left: Math.max(boundLeft, Math.min(anchoredLeft, maxLeft)),
      maxWidth: dropdownMaxWidth,
    };
  } else if (
    horizontalAlignment === 'start' ||
    (horizontalAlignment !== 'end' && rect.x + rect.width <= containerCenter)
  ) {
    // 态一「左对齐」：菜单左边 = trigger 左边（钳在容器左边距内），向右按内容撑大；
    // maxWidth 同时钳「容器宽 − 双边距」与「锚点到容器右边界」——长内容贴界截断不溢出
    const left = Math.max(rect.x, boundLeft);
    horizontal = {
      left,
      maxWidth: Math.max(0, Math.min(dropdownMaxWidth, boundRight - left)),
    };
  } else {
    // 态二「右对齐」：菜单右边 = trigger 右边（钳在容器右边距内），向左按内容撑大；
    // maxWidth 同时钳「容器宽 − 双边距」与「锚点到容器左边界」。弹窗/抽屉宿主内的
    // 右侧 trigger 菜单贴 trigger 向左展开，不外逃宿主（right 锚是窗口右缘偏移）
    const triggerRight = Math.min(rect.x + rect.width, boundRight);
    horizontal = {
      right: screenWidth - triggerRight,
      maxWidth: Math.max(
        0,
        Math.min(dropdownMaxWidth, triggerRight - boundLeft),
      ),
    };
  }
  return {
    position: 'absolute' as const,
    ...vertical,
    ...horizontal,
  };
}

/**
 * measureInWindow 和几何解算使用窗口坐标，但最近的 Paper Portal.Host 可能位于
 * 导航栏下方或局部容器内。按 Portal 定位平面的真实窗口矩形换算四边距离，避免重复
 * 叠加宿主偏移；保留已解算的宽高/边界与调用方样式，不在这里重新钳制。
 */
export function toPortalPosition(
  position: ViewStyle,
  portalRect: TriggerRect,
  windowSize: { width: number; height: number },
): ViewStyle {
  const result = { ...position };
  if (typeof result.top === 'number') result.top -= portalRect.y;
  if (typeof result.left === 'number') result.left -= portalRect.x;
  if (typeof result.bottom === 'number') {
    result.bottom -= windowSize.height - portalRect.y - portalRect.height;
  }
  if (typeof result.right === 'number') {
    result.right -= windowSize.width - portalRect.x - portalRect.width;
  }
  return result;
}
