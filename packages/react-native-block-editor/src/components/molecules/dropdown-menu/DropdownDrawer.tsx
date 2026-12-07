/**
 * @author zhengzhu
 * @date 2026-11-03
 * @description DropdownMenu 抽屉宿主：默认虚拟滚动；显式 height=null 的有界菜单用 View 撑高。
 *              菜单项与 Promise loading 仍复用 MenuItem/useMenuItemPress，不另建业务菜单。
 */
import { useMemoizedFn } from 'ahooks';
import { Fragment, useMemo, useState } from 'react';
import {
  type ListRenderItemInfo,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppDrawer } from "../app-drawer/AppDrawer";
import {
  FlatListDrawer,
  type FlatListDrawerProps,
} from "../app-drawer/FlatListDrawer";
import { SearchDrawer } from "../app-drawer/SearchDrawer";
import { resolveDrawerHeaderPolicy } from "../app-drawer/drawerHeaderPolicy";
import { useDrawerMetrics } from "../app-drawer/useDrawerMetrics";
import { sizes } from "../../../themes/appTheme";

import { isItemLoading } from './DropdownPanel';
import { MenuItem, type MenuItemProps } from './MenuItem';
import { getMenuItemKey } from './itemModel';
import { dropdownMenuStyles as styles } from './styles';
import type { DropdownMenuItem, DropdownMenuProps } from './types';

interface DropdownDrawerProps extends Pick<
  DropdownMenuProps,
  'items' | 'header' | 'footer' | 'emptyComponent' | 'drawerSearch'
> {
  visible: boolean;
  onClose: () => void;
  title?: string;
  height?: DropdownMenuProps['drawerHeight'];
  premeasureKey?: DropdownMenuProps['drawerPremeasureKey'];
  pullToClose?: DropdownMenuProps['drawerPullToClose'];
  selectedItemIndex?: number;
  fixedItemHeight?: number;
  loadingKey: string | null;
  itemNumberOfLines: number;
  onItemPress: MenuItemProps['onItemPress'];
  showIconSlot: boolean;
}

export function DropdownDrawer({
  items,
  header,
  drawerSearch,
  footer,
  emptyComponent,
  height,
  premeasureKey,
  pullToClose,
  selectedItemIndex,
  fixedItemHeight,
  loadingKey,
  itemNumberOfLines,
  onItemPress,
  showIconSlot,
  ...restProps
}: DropdownDrawerProps) {
  const {
    width: screenWidth,
    height: screenHeight,
    fontScale,
  } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { modalWidth, contentBottomInset } = useDrawerMetrics({
    placement: 'bottom',
    height: null,
  });
  const measureWidth = modalWidth ?? screenWidth;
  const { contentTopGap } = resolveDrawerHeaderPolicy({
    title: restProps.title,
  });
  // 只为显式声明的固定有界菜单预热。真实同宽 MenuItem/Yoga 测量保留文字换行，
  // 不能用平均行高猜含分组/分隔线的列表尺寸，也不能在打开后从空 data 重新撑高。
  const shouldPremeasure = premeasureKey !== undefined && height === undefined;
  const measurementKey = useMemo(
    () =>
      JSON.stringify([
        premeasureKey,
        measureWidth,
        fontScale,
        contentTopGap,
        contentBottomInset,
      ]),
    [premeasureKey, measureWidth, fontScale, contentTopGap, contentBottomInset],
  );
  const [measurement, setMeasurement] = useState<{
    key: string;
    height: number;
  }>();
  const measuredHeight =
    measurement?.key === measurementKey ? measurement.height : undefined;
  const measurementReady = !shouldPremeasure || measuredHeight !== undefined;
  const initialScrollIndex = useMemo(
    () =>
      fixedItemHeight !== undefined &&
      !header &&
      !drawerSearch &&
      selectedItemIndex !== undefined &&
      selectedItemIndex > 0
        ? selectedItemIndex
        : undefined,
    [fixedItemHeight, header, drawerSearch, selectedItemIndex],
  );
  const deferRows =
    initialScrollIndex === undefined && (items?.length ?? 0) > 3;
  // 单条 MenuItem 渲染（drawer 模式不挂 onLayout，与 menu 模式互不影响），
  // 同时服务 FlatListDrawer 的 renderItem 与 height=null 的有界菜单 map 两条路径。
  const renderMenuItem = (item: DropdownMenuItem | null, index: number) => (
    <MenuItem
      index={index}
      item={item}
      itemNumberOfLines={itemNumberOfLines}
      loading={isItemLoading(item, index, loadingKey)}
      mode="drawer"
      onItemPress={onItemPress}
      showIconSlot={showIconSlot}
    />
  );
  const renderDrawerItem = useMemoizedFn(
    ({ item, index }: ListRenderItemInfo<DropdownMenuItem | null>) =>
      renderMenuItem(item, index),
  );

  // divider/header/footer/null 行无 id，fallback 行号（列表静态，index 稳定）；
  // id 解析逻辑单源 itemModel.getMenuItemKey，此处仅做 FlatList 要求的 string 化
  const getDrawerItemKey = useMemoizedFn(
    (item: DropdownMenuItem | null, index: number) =>
      String(getMenuItemKey(item, index)),
  );

  // drawer 模式 header 走 FlatListDrawer 的 subHeader（AppDrawer 固定副头部）：吸顶
  // 不随列表滚动，供搜索框等筛选输入常驻（Alternate Post URL 等选择抽屉）；footer 仍
  // 随列表滚动（ListFooterComponent）。边距见 styles.drawerSubHeader（水平 20 与
  // drawer 行 drawerItemPressable 对齐；与列表的间距由 AppDrawer body 顶部 padding 提供）。
  const drawerListFooter = useMemo(
    () => (footer ? <View style={styles.drawerEdgeSlot}>{footer}</View> : null),
    [footer],
  );

  if (height === null) {
    // 固定动作菜单需要一次测出完整内容高度，不门控行、不使用滚动/虚拟化宿主。
    // 允许内容撑到屏幕安全区，避免默认 65%/85% 上限裁掉仍放得下的菜单项。
    return (
      <AppDrawer
        {...restProps}
        height={null}
        pullToClose={pullToClose}
        maxHeightPercentage={
          Math.max(0, screenHeight - insets.top) / screenHeight
        }
        subHeader={header}
        subHeaderStyle={styles.drawerSubHeader}
        // 菜单行通栏（分割线贴边）：显式覆盖抽屉默认 16 横边距——2026-11-05 起
        // AppDrawer 族默认恢复 sizes.md，通栏是本业务的显式 opt-out。
        containerProps={{ style: { paddingHorizontal: 0 } }}
      >
        {items?.length
          ? items.map((item, index) => (
              <Fragment key={getDrawerItemKey(item, index)}>
                {renderMenuItem(item, index)}
              </Fragment>
            ))
          : emptyComponent}
        {drawerListFooter}
      </AppDrawer>
    );
  }

  return (
    // 选择菜单用 FlatListDrawer 虚拟滚动（Tax category 等几十项长列表）；
    // 行渲染委托 MenuItem（drawer 模式不挂 onLayout，与 menu 模式互不影响）；
    // header 经 subHeader 吸顶（搜索框常驻），列表行继续走 FlatList windowing。
    <>
      {shouldPremeasure && !measurementReady ? (
        <Portal>
          <View
            key={measurementKey}
            testID="dropdown-drawer-measure"
            collapsable={false}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              measureStyles.content,
              {
                width: measureWidth,
                paddingTop: contentTopGap,
                paddingBottom: sizes.md + contentBottomInset,
              },
            ]}
            onLayout={event => {
              const { height: contentHeight } = event.nativeEvent.layout;
              if (contentHeight > 0) {
                setMeasurement({ key: measurementKey, height: contentHeight });
              }
            }}
          >
            {items?.length
              ? items.map((item, index) => (
                  <Fragment key={getDrawerItemKey(item, index)}>
                    {renderMenuItem(item, index)}
                  </Fragment>
                ))
              : emptyComponent}
            {drawerListFooter}
          </View>
        </Portal>
      ) : null}
      <DropdownListDrawer
        {...restProps}
        drawerSearch={drawerSearch}
        visible={restProps.visible && measurementReady}
        height={height}
        listStyle={shouldPremeasure ? { height: measuredHeight } : undefined}
        pullToClose={pullToClose}
        selectedItemIndex={
          initialScrollIndex === undefined ? selectedItemIndex : undefined
        }
        containerProps={
          fixedItemHeight === undefined
            ? undefined
            : {
                ...(initialScrollIndex !== undefined
                  ? { initialScrollIndex }
                  : {}),
                getItemLayout: (_data, index) => ({
                  length: fixedItemHeight,
                  offset: fixedItemHeight * index,
                  index,
                }),
              }
        }
        // 需要首帧直接落在选中项的固定行高菜单（如 Font sheet）使用 initialScrollIndex，
        // 并跳过 opened 后的二次 selected 定位；其余可增长候选仍保留默认双区 + windowing。
        // 已在打开前测过的固定菜单首帧直接给出 data；保留 FlatList 真实窗口化。
        deferRows={shouldPremeasure ? false : deferRows}
        data={items ?? []}
        renderItem={renderDrawerItem}
        extraData={loadingKey}
        keyExtractor={getDrawerItemKey}
        subHeader={header}
        subHeaderStyle={styles.drawerSubHeader}
        // 与上方 auto-height 菜单分支同口径：菜单行通栏。FlatListDrawer 默认横边距已恢复
        // sizes.md（2026-11-05），通栏须由本分支显式 opt-out（经 contentContainerStyle——
        // containerProps.style 会被 listContainer 覆盖、走不通）。
        contentContainerStyle={{ paddingHorizontal: 0 }}
        ListFooterComponent={drawerListFooter ?? undefined}
        ListEmptyComponent={
          emptyComponent ? () => <>{emptyComponent}</> : undefined
        }
      />
    </>
  );
}

/** Preserve generic menus; only explicitly searchable candidates use the shared search shell. */
function DropdownListDrawer({
  drawerSearch,
  subHeader,
  subHeaderStyle,
  ...restProps
}: FlatListDrawerProps<DropdownMenuItem | null> &
  Pick<DropdownMenuProps, 'drawerSearch'>) {
  if (drawerSearch) {
    return (
      <SearchDrawer
        {...restProps}
        {...drawerSearch}
        searchHeaderStyle={{ paddingHorizontal: 20 }}
      />
    );
  }
  return (
    <FlatListDrawer
      {...restProps}
      subHeader={subHeader}
      subHeaderStyle={subHeaderStyle}
    />
  );
}

const measureStyles = StyleSheet.create({
  // Portal 中按真实抽屉 body 的宽度测量，不参与父布局、不接触摸/无障碍，不限高度。
  content: { position: 'absolute', top: 0, left: 0, opacity: 0 },
});
