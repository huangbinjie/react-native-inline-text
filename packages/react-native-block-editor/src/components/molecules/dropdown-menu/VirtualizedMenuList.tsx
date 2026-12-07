/**
 * @author zhengzhu
 * @date 2026-11-02
 * @description Opt-in menu 的唯一窗口化宿主：真实 items data、短内容自收缩、变高选中行定位。
 *              不设 initialScrollIndex/getItemLayout：header 先正常挂载，可变高行以 RN 实测恢复。
 */
import { useMemoizedFn } from 'ahooks';
import { type ReactNode, useRef, useState } from 'react';
import { type FlatList, type ListRenderItem, View } from 'react-native';

import { AppFlatList } from "../../atoms/ui/flat-list/AppFlatList";
import { useSelectedItemScroll } from "../../atoms/ui/flat-list/useSelectedItemScroll";

import { getMenuItemKey } from './itemModel';
import { dropdownMenuStyles as styles } from './styles';
import type { DropdownMenuItem } from './types';

type Item = DropdownMenuItem | null;
const EMPTY_ITEMS: Item[] = [];

interface VirtualizedMenuListProps {
  items?: Item[];
  ready: boolean;
  header?: ReactNode;
  maxHeight: number;
  selectedItemIndex: number;
  renderItem: ListRenderItem<Item>;
  extraData: unknown;
}

export function VirtualizedMenuList({
  items = EMPTY_ITEMS,
  ready,
  header,
  maxHeight,
  selectedItemIndex,
  renderItem,
  extraData,
}: VirtualizedMenuListProps) {
  const listRef = useRef<FlatList<Item>>(null);
  const headerHeightRef = useRef(0);
  const [contentHeight, setContentHeight] = useState<number>();

  const { tryScrollToSelected, handleLayout, handleScrollToIndexFailed } =
    useSelectedItemScroll({
      listRef,
      ready,
      selectedItemIndex,
      itemCount: items.length,
      getHeaderHeight: () => headerHeightRef.current,
    });

  const renderRow = useMemoizedFn<ListRenderItem<Item>>(info => (
    <View onLayout={tryScrollToSelected}>{renderItem(info)}</View>
  ));
  const keyExtractor = useMemoizedFn((item: Item, index: number) =>
    String(getMenuItemKey(item, index)),
  );

  return (
    <AppFlatList
      ref={listRef}
      testID="dropdown-menu-list"
      data={ready ? items : EMPTY_ITEMS}
      extraData={extraData}
      renderItem={renderRow}
      keyExtractor={keyExtractor}
      windowSize={3}
      style={[
        styles.scrollView,
        { maxHeight },
        // 不用固定 max 撑高短菜单；内容尺寸由真实宿主回报，过滤后也会自然缩回。
        contentHeight !== undefined && {
          height: Math.min(contentHeight, maxHeight),
        },
      ]}
      contentContainerStyle={styles.scrollContent}
      ListHeaderComponent={
        header ? (
          <View
            onLayout={event => {
              headerHeightRef.current = event.nativeEvent.layout.height;
              tryScrollToSelected();
            }}
          >
            {header}
          </View>
        ) : undefined
      }
      onLayout={handleLayout}
      onContentSizeChange={(_width, height) => {
        setContentHeight(height);
        tryScrollToSelected();
      }}
      onScroll={tryScrollToSelected}
      // RN 在 cell 测量入账后重算 viewability；补上子 View layout 先于 cell 入账的时序。
      onViewableItemsChanged={tryScrollToSelected}
      scrollEventThrottle={16}
      onScrollToIndexFailed={handleScrollToIndexFailed}
    />
  );
}
