/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description Tabs / TabPane 复合标签导航（underline 下划线 / segmented 圆角药丸两种形态，
 *              共用 SlidingIndicator 滑动指示器）。本文件只保留组件主体与组装。
 *
 *              ## 文件组织
 *              本目录按职责拆分（原单文件 515 行）：
 *              - `tabsTypes.ts` — 公开类型（TabPaneProps / TabsProps / TabVariant / TabSize）
 *                与内部 tab 几何 TabLayout
 *              - `tabsConstants.ts` — 指示器高度与随 variant 的默认配色预设
 *              - `tabsStyles.ts` — 样式表（tab bar / segment / 指示器外形 / 复合 label 容器）
 *              - `useTabLayout.ts` — tab 几何测量、全量几何就绪判定、活动 tab 滚动可见
 *              - `SlidingIndicator.tsx` — 滑动指示器（两种 variant 共用）
 *              - `tabLabelStyleContext.ts` — 焦点样式（色/字号）下发通道，供复合 label 读取
 */
import React, { type ReactElement, type ReactNode, useCallback } from 'react';
import { ScrollView, View } from 'react-native';

import { AppPressable } from "../AppPressable";
import { Typography } from "../Typography";
import { colors } from "../../../../themes/appTheme";

import { SlidingIndicator } from './SlidingIndicator';
import { TabLabelStyleContext } from './tabLabelStyleContext';
import {
  SEGMENTED_DEFAULT_COLORS,
  UNDERLINE_DEFAULT_COLORS,
  UNDERLINE_TAB_BAR_HEIGHT,
} from './tabsConstants';
import { tabsStyles } from './tabsStyles';
import type { TabPaneProps, TabsProps } from './tabsTypes';
import { useTabLayout } from './useTabLayout';

export type { TabPaneProps, TabSize, TabsProps, TabVariant } from './tabsTypes';

function collectTabPanes<T extends string>(
  children: ReactNode,
): ReactElement<TabPaneProps<T>>[] {
  return React.Children.toArray(children).flatMap(
    (child): ReactElement<TabPaneProps<T>>[] => {
      if (!React.isValidElement(child)) {
        return [];
      }

      if (child.type === TabPane) {
        return [child as ReactElement<TabPaneProps<T>>];
      }

      if (child.type === React.Fragment) {
        const fragmentChild = child as ReactElement<{ children?: ReactNode }>;

        return collectTabPanes<T>(fragmentChild.props.children);
      }

      return [];
    },
  );
}

/**
 * Tab 声明载体。Tabs 从 children 收集 TabPane 的 `{label, tabKey, disabled}` 渲染
 * tab bar；自身不渲染内容（内容由消费方在 Tabs 外部按 activeKey 切换）。
 */
export function TabPane<T extends string = string>(
  _props: TabPaneProps<T>,
): null {
  return null;
}

export function Tabs<T extends string>({
  activeKey,
  activeTextColor,
  backgroundColor,
  children,
  inactiveTextColor,
  indicatorColor,
  indicatorStyle,
  onChange,
  scrollable = false,
  segmentStyle,
  showTabBar = true,
  size = 'default',
  style,
  tabBarHorizontalPadding = 0,
  tabBarStyle,
  tabButtonSpacing = 24,
  testID,
  variant = 'underline',
}: TabsProps<T>) {
  const isSegmented = variant === 'segmented';
  const isSmallSize = size === 'small';
  const tabBarHeight = isSmallSize ? 28 : UNDERLINE_TAB_BAR_HEIGHT;
  const segmentedHeight = isSmallSize ? 28 : 36;
  const tabFontSize = isSmallSize ? 13 : 15;
  // label 实际字号（plain 与 composite 共用同一值，避免两者出现视觉落差）
  const labelFontSize = isSmallSize && isSegmented ? 15 : tabFontSize;

  const panes = collectTabPanes<T>(children);

  // 有任意 TabPane 设了 flex → segments 按比例撑满父容器；都没有 → 各自内容宽度
  const hasFlexSegments = panes.some(p => p.props.flex != null);

  // 颜色默认值随 variant（模块级预设表，props 覆盖）
  const defaultColors = isSegmented
    ? SEGMENTED_DEFAULT_COLORS
    : UNDERLINE_DEFAULT_COLORS;
  const resolvedActiveTextColor = activeTextColor ?? defaultColors.active;
  const resolvedInactiveTextColor = inactiveTextColor ?? defaultColors.inactive;
  const resolvedIndicatorColor = indicatorColor ?? defaultColors.indicator;
  const resolvedBackgroundColor =
    backgroundColor ?? defaultColors.background ?? colors.shades[100];

  const {
    activeTabLayout,
    geometryReady,
    handleTabBarLayout,
    handleTabBarScroll,
    handleTabLayout,
    scrollActiveTabIntoView,
    tabBarScrollRef,
  } = useTabLayout({ activeKey, panes, scrollable });

  const handleTabPress = useCallback(
    (key: T, isActive: boolean) => {
      if (isActive) {
        return;
      }

      // 滑块不在此先行更新：滑块几何在渲染期由 activeKey 派生（见 activeTabLayout），
      // 与文字变色同一次提交。若在 onChange 前手动把滑块移到目标 tab，卡顿/频繁操作时
      // 会出现「滑块先滑过去、文字还未变黑，随后滑块又被拉回起点」的错位（曾反复出现）。
      scrollActiveTabIntoView(key);
      onChange(key);
    },
    [onChange, scrollActiveTabIntoView],
  );

  return (
    <View
      testID={testID}
      style={[
        isSegmented && { alignSelf: 'stretch' },
        isSegmented && hasFlexSegments && { flex: 1 },
        style,
      ]}
      collapsable={!showTabBar}
    >
      {showTabBar ? (
        <ScrollView
          horizontal={scrollable}
          ref={scrollable ? tabBarScrollRef : undefined}
          scrollEnabled={scrollable}
          showsHorizontalScrollIndicator={false}
          testID={scrollable && testID ? `${testID}-scroll` : undefined}
          onLayout={scrollable ? handleTabBarLayout : undefined}
          onScroll={scrollable ? handleTabBarScroll : undefined}
          scrollEventThrottle={16}
          contentContainerStyle={
            scrollable ? tabsStyles.scrollableContent : null
          }
        >
          <View
            style={[
              isSegmented ? tabsStyles.segmentedContainer : tabsStyles.tabBar,
              scrollable ? tabsStyles.scrollableTabBar : null,
              isSegmented
                ? {
                    ...(isSmallSize
                      ? {
                          backgroundColor: 'transparent',
                          padding: 0,
                          borderRadius: 0,
                          alignItems: 'center',
                        }
                      : {
                          backgroundColor: resolvedBackgroundColor,
                        }),
                  }
                : null,
              !isSegmented ? { minHeight: tabBarHeight } : null,
              tabBarHorizontalPadding > 0
                ? { paddingHorizontal: tabBarHorizontalPadding }
                : null,
              tabBarStyle,
            ]}
          >
            {/* 两种形态复用同一 SlidingIndicator：segmented=圆角背景药丸，underline=贴底小横线。
                外形由 style 区分；动态 width/translateX 由 SlidingIndicator 内部接管。
                滑块在全量几何就绪（所有 tab 测量完成）后才渲染并一次性初始化。 */}
            {geometryReady ? (
              <SlidingIndicator
                testID={testID ? `${testID}-indicator` : undefined}
                x={activeTabLayout?.x ?? 0}
                width={activeTabLayout?.width ?? 0}
                backgroundColor={resolvedIndicatorColor}
                radius={isSegmented ? (isSmallSize ? 28 : 30) : 999}
                style={[
                  isSegmented
                    ? tabsStyles.segmentedIndicator
                    : tabsStyles.underlineIndicator,
                  indicatorStyle,
                ]}
              />
            ) : null}
            {panes.map((pane, index) => {
              const isActive = pane.props.tabKey === activeKey;
              const isDisabled = Boolean(pane.props.disabled);
              const labelColor = isActive
                ? resolvedActiveTextColor
                : resolvedInactiveTextColor;
              // 复合 label（ReactNode，如「文字 + 计数角标」）：不能套进 Typography——
              // View 嵌在 Text 内会让 RN 走 inline-view 路径，字体度量与垂直布局按嵌套
              // 文本计算，导致该 tab 的 label 与其他 tab 的纯文字 label 错位。
              // 改为 View 承载，色/字号经 TabLabelStyleContext 下发（等价 web CSS 继承）。
              const isCompositeLabel =
                typeof pane.props.label !== 'string' &&
                typeof pane.props.label !== 'number';

              return (
                <AppPressable
                  key={pane.props.tabKey}
                  accessibilityRole="tab"
                  accessibilityState={{
                    disabled: isDisabled,
                    selected: isActive,
                  }}
                  disabled={isDisabled}
                  hitSlop={4}
                  onLayout={event => handleTabLayout(pane.props.tabKey, event)}
                  onPress={() => handleTabPress(pane.props.tabKey, isActive)}
                  style={[
                    isSegmented ? tabsStyles.segment : tabsStyles.tabButton,
                    isSegmented && hasFlexSegments
                      ? { flex: pane.props.flex ?? 1 }
                      : isSegmented && pane.props.flex
                        ? { flex: pane.props.flex }
                        : null,
                    isSegmented
                      ? {
                          height: segmentedHeight,
                          borderRadius: isSmallSize ? 28 : 18,
                          paddingHorizontal: isSmallSize ? 12 : undefined,
                          paddingVertical: isSmallSize ? 4 : undefined,
                          // 背景只由滑动 indicator 提供（动画到位后停留在选中 tab），
                          // 按钮不叠加静态背景，避免切换时「按钮背景先亮 + 滑块还在路上」的双重背景
                        }
                      : null,
                    isSegmented ? segmentStyle : null,
                    !isSegmented ? { minHeight: tabBarHeight } : null,
                    !isSegmented && index < panes.length - 1
                      ? { marginRight: tabButtonSpacing }
                      : null,
                  ]}
                >
                  {isCompositeLabel ? (
                    <TabLabelStyleContext.Provider
                      value={{ color: labelColor, fontSize: labelFontSize }}
                    >
                      <View style={tabsStyles.compositeLabel}>
                        {pane.props.label}
                      </View>
                    </TabLabelStyleContext.Provider>
                  ) : (
                    <Typography
                      color={labelColor}
                      variant={
                        isSegmented && !isSmallSize ? 'body2' : undefined
                      }
                      weight="lg"
                      style={{
                        borderWidth: 1,
                        fontSize: labelFontSize,
                      }}
                    >
                      {pane.props.label}
                    </Typography>
                  )}
                </AppPressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}
