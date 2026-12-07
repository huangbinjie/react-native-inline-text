/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description Tabs 的 tab 几何测量与滚动状态（layout 同步存储 / 渲染快照 / 全量就绪判定 /
 *              活动 tab 滚动可见），从 Tabs.tsx 拆出，行为不变。
 */
import type { ReactElement } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
} from 'react-native';

import type { TabLayout, TabPaneProps } from './tabsTypes';

interface UseTabLayoutParams<T extends string> {
  activeKey: T;
  panes: ReactElement<TabPaneProps<T>>[];
  scrollable: boolean;
}

export function useTabLayout<T extends string>({
  activeKey,
  panes,
  scrollable,
}: UseTabLayoutParams<T>) {
  const tabBarScrollRef = useRef<ScrollViewInstance | null>(null);
  const tabBarWidthRef = useRef(0);
  const tabBarOffsetRef = useRef(0);
  // 滑块几何在渲染期从「当前 activeKey 对应的已测量 layout」派生（单一数据源），
  // 与 tab 文字颜色同源于同一次 activeKey 提交 —— 滑块不 press 先行、不 effect 追写：
  // 焦点文字变黑与滑块启动动画同帧，卡顿/频繁操作时二者不会脱节、滑块不会弹回旧 tab。
  // tabLayoutsRef 是 layout 事件的同步存储（scroll 等事件回调内可立即读到最新几何）；
  // tabLayouts state 是其渲染快照，layout 变化后重渲染，派生值取与本次渲染同帧的几何。
  const [tabLayouts, setTabLayouts] = useState<ReadonlyMap<string, TabLayout>>(
    () => new Map(),
  );
  // 独立初始实例：避免 layout 事件直接 set 突变被 state 引用的初始 Map
  const tabLayoutsRef = useRef(new Map<string, TabLayout>());
  // 全量几何就绪：所有 TabPane 完成首次有效测量后才渲染滑块并一次性初始化；
  // 就绪后同值 layout 事件在 ref 层去重（不再重复计算），仅真实几何变化才更新快照
  const [geometryReady, setGeometryReady] = useState(false);
  const activeTabLayout = (() => {
    const layout = tabLayouts.get(activeKey);
    return layout && layout.width > 0 ? layout : null;
  })();

  const scrollActiveTabIntoView = useCallback(
    (key: T) => {
      if (!scrollable) {
        return;
      }

      const layout = tabLayoutsRef.current.get(key);
      const viewportWidth = tabBarWidthRef.current;
      if (!layout || viewportWidth <= 0) {
        return;
      }

      const horizontalInset = 12;
      const visibleStart = layout.x - horizontalInset;
      const visibleEnd = layout.x + layout.width + horizontalInset;
      const currentOffset = tabBarOffsetRef.current;
      const targetOffset =
        visibleStart < currentOffset
          ? visibleStart
          : visibleEnd > currentOffset + viewportWidth
            ? visibleEnd - viewportWidth
            : currentOffset;

      if (targetOffset > 0 || visibleStart < currentOffset) {
        tabBarScrollRef.current?.scrollTo({
          animated: true,
          x: Math.max(0, targetOffset),
        });
      }
    },
    [scrollable],
  );

  useEffect(() => {
    scrollActiveTabIntoView(activeKey);
  }, [activeKey, scrollActiveTabIntoView]);

  const handleTabLayout = useCallback(
    (key: T, event: LayoutChangeEvent) => {
      const { height, width, x, y } = event.nativeEvent.layout;

      // 核心防御：组件在后台被隐藏/父容器重排时会收到宽高为 0 的异常 layout，
      // 若写入 tabLayoutsRef 会把滑块目标缩没（正确显示后消失）。
      // 直接丢弃这类事件，保留上一次有效几何。
      if (width === 0 && height === 0) {
        return;
      }

      const previous = tabLayoutsRef.current.get(key);

      if (
        previous?.height === height &&
        previous.width === width &&
        previous.x === x &&
        previous.y === y
      ) {
        return;
      }

      const layout = { height, width, x, y };
      // 同步写入 ref（同一 layout 事件内 scroll 回调立即可读）+ 更新渲染快照
      tabLayoutsRef.current.set(key, layout);

      // 全量几何就绪检查：所有 pane 均有有效宽度后一次性置位（此后不重复检查）
      if (!geometryReady) {
        const allMeasured = panes.every(pane => {
          const paneLayout = tabLayoutsRef.current.get(pane.props.tabKey);
          return paneLayout != null && paneLayout.width > 0;
        });
        if (allMeasured) {
          setGeometryReady(true);
        }
      }

      setTabLayouts(new Map(tabLayoutsRef.current));

      if (key === activeKey) {
        scrollActiveTabIntoView(key);
      }
    },
    [activeKey, geometryReady, panes, scrollActiveTabIntoView],
  );

  // 滚动容器尺寸/偏移的同步存储（仅在 scrollable 时挂到 ScrollView 上）：
  // 宽度用于可见性计算，偏移用于判断目标 tab 是否已在视口内
  const handleTabBarLayout = useCallback((event: LayoutChangeEvent) => {
    tabBarWidthRef.current = event.nativeEvent.layout.width;
  }, []);

  const handleTabBarScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      tabBarOffsetRef.current = event.nativeEvent.contentOffset.x;
    },
    [],
  );

  return {
    activeTabLayout,
    geometryReady,
    handleTabBarLayout,
    handleTabBarScroll,
    handleTabLayout,
    scrollActiveTabIntoView,
    tabBarScrollRef,
  };
}
