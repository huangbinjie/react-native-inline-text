/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description Tabs 的类型定义（公开的 TabPaneProps / TabsProps / TabVariant / TabSize，
 *              以及内部 tab 几何 TabLayout），从 Tabs.tsx 拆出，行为不变。
 */
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export interface TabPaneProps<T extends string = string> {
  /** tab 文案；ReactNode 用于复合标签（如文字 + 计数角标，角标自带配色不受
   *  active/inactive 文字色影响） */
  label: ReactNode;
  tabKey: T;
  /** 选项级禁用：press 不触发 onChange */
  disabled?: boolean;
  /** segmented 模式下，控制该 segment 的 flex 比例（默认1） */
  flex?: number;
}

export type TabVariant = 'underline' | 'segmented';
export type TabSize = 'default' | 'small';

export interface TabsProps<T extends string> {
  activeKey: T;
  activeTextColor?: string;
  /** 仅 segmented variant：容器底色（默认 shades[100]） */
  backgroundColor?: string;
  children: ReactNode;
  inactiveTextColor?: string;
  indicatorColor?: string;
  indicatorStyle?: StyleProp<ViewStyle>;
  onChange: (key: T) => void;
  /** 仅 segmented variant：单个 segment 容器样式（如 `{flex:1}` 等宽） */
  segmentStyle?: StyleProp<ViewStyle>;
  /** tab 数量超出容器时允许横向滚动，并自动滚动到 active tab */
  scrollable?: boolean;
  /** 是否渲染 tab bar（false 隐藏整条 tab 栏，仅保留 Tabs 占位） */
  showTabBar?: boolean;
  /** 仅 underline variant：'default' 高 48/字号 15, 'small' 高 23/字号 13 */
  size?: TabSize;
  style?: StyleProp<ViewStyle>;
  /**
   * 仅 underline variant：tab 栏内容左右内边距。通栏（full-bleed）用法：
   * 调用方先把外层容器边距清零（header 用 `headerStyle={{ paddingHorizontal: 0 }}`，
   * 内容流用负 margin `-useScreenHorizontalPadding()`），再传同值给本 prop ——
   * 底线/滚动区通栏出血、tab 文字仍与页面内容对齐；scrollable 时 padding 随内容
   * 首尾滚动（可滚到边缘、首尾留边距）。页面取 `useScreenHorizontalPadding()`，
   * 抽屉体系固定 `sizes.md`。
   * scrollable 下底线随内容宽延伸（tab 总宽不足一屏时右侧不止于屏缘）。
   */
  tabBarHorizontalPadding?: number;
  tabBarStyle?: StyleProp<ViewStyle>;
  tabButtonSpacing?: number;
  testID?: string;
  /** 视觉形态：'underline'（下划线，默认）| 'segmented'（圆角药丸） */
  variant?: TabVariant;
}

/** 单个 tab 的 layout 事件原始几何，作为滑块定位与「活动 tab 滚动可见」计算的输入。 */
export interface TabLayout {
  height: number;
  width: number;
  x: number;
  y: number;
}
