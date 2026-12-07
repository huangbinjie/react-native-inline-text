import { useBoolean, useMemoizedFn } from 'ahooks';
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { DisclosureIcon } from "../atoms/icons/DisclosureIcon";
import { AppPressable } from "../atoms/ui/AppPressable";
import {
  DropdownMenu,
  type DropdownMenuActionItem,
  type DropdownMenuItem,
  type DropdownMenuProps,
} from "./dropdown-menu/DropdownMenu";
import { DropdownTriggerContent } from "./dropdown-menu/DropdownTriggerContent";
import { colors } from "../../themes/appTheme";
import { border, brand, radius, text } from "../../themes/designTheme";

export interface DropdownContainerProps {
  /** 药丸内容（直接渲染，调用方负责 Typography 样式） */
  label: ReactNode;
  /** 药丸选中态（绿底绿边） */
  selected?: boolean;
  /** 禁用：隐藏箭头 + 置灰（opacity 0.6）+ 不可点 */
  disabled?: boolean;
  /** 浮层内容（渲染为浮层 header；与 items 二选一或并存） */
  children?: ReactNode;
  /**
   * 弹层顶部固定插槽（透传 DropdownMenu 的 `pinnedHeader`：滚动区上方、不随列表滚动），
   * 供搜索框等吸顶输入——先例：analytics affiliate 过滤器（搜索 + 候选列表浮层）。
   */
  pinnedHeader?: ReactNode;
  /** 触发药丸的 testID（交互回归定位用；浮层容器自身 testID 不经本组件） */
  triggerTestID?: string;
  /** 键盘优先收起（透传 DropdownMenu：触发时先收键盘再展开浮层） */
  dismissKeyboardFirst?: boolean;
  /** 药丸样式覆盖 */
  triggerStyle?: StyleProp<ViewStyle>;
  /** 浮层样式覆盖（圆角/iOS 阴影已内置） */
  contentStyle?: StyleProp<ViewStyle>;
  /** 右侧箭头尺寸，默认 24 */
  arrowSize?: number;
  /**
   * 是否渲染内置右侧箭头，默认 true。传 false 表示**箭头由调用方自带**（label 内自绘）——
   * 先例：Post selector URL bar 的「数字 + 箭头」共用同一灰色药丸，箭头必须落在 label 里，
   * 不能再由组件在药丸右侧另画一个（web 源：katana-web/apps/web/src/app/(pages)/post/view/
   * PostSelector.tsx 的 count pill 内嵌 DownLine）。
   */
  showArrow?: boolean;
  /** 受控显隐 */
  visible?: boolean;
  onVisibleChange?: (open: boolean) => void;
  /** 浮层占满屏宽（左右各留 16px） */
  fullWidth?: boolean;
  /** 浮层占满屏宽（fullWidth）模式宽度上限，用于浮层在抽屉等受限容器内不溢出宿主 */
  maxWidth?: number;
  /** 菜单与 trigger 同宽（透传 DropdownMenu；默认 false=内容自适应宽） */
  matchTriggerWidth?: boolean;
  /** 菜单内容的最小横向画布宽度；超出视口时在菜单内横向滚动。 */
  horizontalContentMinWidth?: number;
  /**
   * trigger 形态：
   * - 'pill'（默认）：边框胶囊（白底 + border + 展开箭头 UpLine/DownLine）；
   * - 'text'：无边框透明底纯文字（勾选型 filter 等场景），箭头与 pill 同用
   *   DownLine/UpLine。
   */
  variant?: 'pill' | 'text';
  /** trigger 容器样式（如全宽药丸传 { width: '100%' }） */
  containerStyle?: StyleProp<ViewStyle>;
  /** menu 候选窗口化（默认 false；透传 DropdownMenu，不改变浮层 UX） */
  virtualized?: boolean;
  /** 菜单项列表（透传 DropdownMenu） */
  items?: (DropdownMenuItem | null)[];
  onItemPress?: (item: DropdownMenuActionItem) => void;
  placement?: 'auto' | 'top' | 'bottom';
  /**
   * trigger 在 ScrollView stickyHeaderIndices 内时，传宿主屏幕自己的滚动偏移 ref：
   * Fabric iOS 下 sticky 节点的 measureInWindow 不含 sticky 补偿，需要还原视觉坐标，
   * 否则多次滚动后浮层会偏离宿主。详见 DropdownMenuProps.stickyScrollOffsetRef。
   */
  stickyScrollOffsetRef?: { current: number };
  /** 下拉动画滑动距离，默认 24 */
  slideDistance?: number;
  /** 展示模式（透传 DropdownMenu）：'menu' 锚定浮层（默认）| 'drawer' 底部抽屉 */
  presentation?: 'menu' | 'drawer';
  /** drawer 模式标题（透传 DropdownMenu.drawerTitle） */
  drawerTitle?: string;
  /**
   * drawer 高度（透传 DropdownMenu.drawerHeight）：数值/百分比 = 固定高虚拟滚动列表；
   * null = 有界菜单内容撑高。可搜索候选列表传固定值（如 '90%'）防搜索抖动几何。
   */
  drawerHeight?: DropdownMenuProps['drawerHeight'];
  /** Search/action/compact info slots for drawer presentation only. */
  drawerSearch?: DropdownMenuProps['drawerSearch'];
  /** 列表空态占位（透传 DropdownMenu.emptyComponent，drawer 固定高抽屉的居中空态位） */
  emptyComponent?: ReactNode;
}

const DEFAULT_ARROW_SIZE = 24;

/**
 * 通用下拉容器（base）：内置药丸 trigger（label + 右箭头展开/收起自动切换 + selected 态）
 * + 浮层容器（DropdownMenu + 圆角16 + iOS 阴影 + 下拉动画）+ 内容插槽（children→header / items）。
 * 受控（visible/onVisibleChange）或非受控。label 由调用方传 Typography 以保留各自样式。
 *
 * 展示模式（2026-11-05 增补，透传 DropdownMenu）：缺省 'menu' 锚定浮层；'drawer' 改由
 * 底部抽屉承载候选——可搜索的长候选列表建议 drawer + 固定 drawerHeight（如 '90%'，
 * AppDrawer 列表抽屉统一口径）：搜索只更新 items、不改变抽屉几何，消除锚定浮层
 * 「候选变高矮 → 面板高度抖动」。drawer 模式下 children（header）经 FlatListDrawer
 * subHeader **吸顶**（搜索框常驻位）；`pinnedHeader` 是 menu 模式专用插槽、drawer 不消费。
 * 先例：analytics affiliate 过滤器（原锚定下拉 + pinnedHeader 搜索 → 抽屉 + 固定高）。
 */
export function DropdownContainer({
  label,
  selected = false,
  disabled = false,
  children,
  pinnedHeader,
  triggerTestID,
  dismissKeyboardFirst,
  triggerStyle,
  contentStyle,
  containerStyle,
  arrowSize = DEFAULT_ARROW_SIZE,
  showArrow = true,
  variant = 'pill',
  visible,
  onVisibleChange,
  fullWidth,
  maxWidth,
  matchTriggerWidth,
  horizontalContentMinWidth,
  items,
  virtualized,
  onItemPress,
  placement,
  stickyScrollOffsetRef,
  slideDistance,
  presentation = 'menu',
  drawerTitle,
  drawerHeight,
  drawerSearch,
  emptyComponent,
}: DropdownContainerProps) {
  const isControlled = visible !== undefined;
  const [internalOpen, { set: setInternalOpen }] = useBoolean(false);
  const open = isControlled ? visible : internalOpen;

  const handleVisibleChange = useMemoizedFn((next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onVisibleChange?.(next);
  });

  return (
    <DropdownMenu
      disableTriggerPress
      fullWidth={fullWidth}
      maxWidth={maxWidth}
      matchTriggerWidth={matchTriggerWidth}
      horizontalContentMinWidth={horizontalContentMinWidth}
      containerStyle={containerStyle}
      placement={placement}
      stickyScrollOffsetRef={stickyScrollOffsetRef}
      presentation={presentation}
      drawerTitle={drawerTitle}
      drawerHeight={drawerHeight}
      drawerSearch={drawerSearch}
      emptyComponent={emptyComponent}
      slideDistance={slideDistance ?? DEFAULT_ARROW_SIZE}
      dismissKeyboardFirst={dismissKeyboardFirst}
      visible={open}
      onVisibleChange={handleVisibleChange}
      items={items}
      virtualized={virtualized}
      onItemPress={onItemPress}
      header={children}
      pinnedHeader={pinnedHeader}
      contentStyle={[styles.content, contentStyle]}
      trigger={onPress => (
        <AppPressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={disabled ? undefined : onPress}
          // 透传 disabled：除 `onPress` 置空外，显式设 Pressable.disabled 以正确输出
          // accessibilityState.disabled（否则仅 onPress 为空时 a11y 态缺失）。
          disabled={disabled}
          testID={triggerTestID}
          style={[
            styles.pill,
            variant === 'text' && styles.pillText,
            selected ? styles.pillSelected : null,
            triggerStyle,
            disabled && styles.pillDisabled,
          ]}
        >
          <DropdownTriggerContent
            label={label}
            trailing={
              showArrow &&
              !disabled && (
                <DisclosureIcon
                  expanded={open}
                  color={text.title}
                  size={arrowSize}
                />
              )
            }
          />
        </AppPressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  // text 模式：无边框透明底（箭头与 pill 同用默认，见 variant 注释）
  pillText: {
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
  },
  pill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 62,
    borderWidth: 1,
    borderColor: border.default,
    backgroundColor: colors.white.a100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pillSelected: {
    borderColor: brand.greenSecondary,
    backgroundColor: colors.green[50],
  },
  pillDisabled: {
    opacity: 0.6,
  },
  content: {
    // 不覆盖 DropdownMenu 的 paddingVertical 8：弹出层整体上下边距对齐设计稿 8。
    // （此前 paddingVertical: 0 会让 items 紧贴容器上下边缘，整体缺上下边距）
    borderRadius: radius.md,
    shadowColor: colors.black.a100,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
});
