/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的浮层下拉面板（menu 展示模式）：全屏点击背板 + 进出场动画容器
 *              + 滚动区（header / 菜单项 / footer），从 DropdownMenu.tsx 拆出，行为不变。
 *
 *              纯组装：定位样式、可见性、动画值与键盘优先收起均由主组件持有，本组件只负责
 *              把节点拼出来（Portal 内容）；接口等待的 loadingItem 也仅透传给 MenuItem。
 */
import { useMemoizedFn } from 'ahooks';
import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type ListRenderItemInfo,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  StyleSheet,
  View,
  type ViewInstance,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { Portal } from 'react-native-paper';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { AppPressable } from "../../atoms/ui/AppPressable";

import { MenuItem } from './MenuItem';
import { VirtualizedMenuList } from './VirtualizedMenuList';
import { getMenuItemKey, isActionItem } from './itemModel';
import { toPortalPosition } from './positioning';
import { dropdownMenuStyles as styles } from './styles';
import type {
  DropdownMenuActionItem,
  DropdownMenuItem,
  TriggerRect,
} from './types';

/**
 * 判断某行是否处于接口等待 loading：命中 loadingKey 的 action 项渲染 spinner 并禁点。
 * 按键（id/index，getMenuItemKey 同源）而非引用匹配——调用方在等待期重建 items
 * （新对象引用）不失配，spinner/禁用不闪灭。抽屉模式（DropdownDrawer.renderMenuItem）
 * 与浮层模式（本组件 content）共用，避免重复判定。
 */
export function isItemLoading(
  item: DropdownMenuItem | null,
  index: number,
  loadingKey?: string | null,
): boolean {
  return (
    !!item &&
    isActionItem(item) &&
    String(getMenuItemKey(item, index)) === loadingKey
  );
}

export interface DropdownPanelProps {
  /** Opt-in 真窗口化；默认路径不门控、不改 ScrollView 行为。 */
  virtualized?: boolean;
  /** 当前 enter 真正 finished 才允许 data/footer；退出保留到淡出结束，重开重新门控。 */
  contentReady?: boolean;
  selectedItemIndex?: number;
  /** 浮层透明度与位移动画样式（usePopupAnimation 驱动） */
  animatedStyle: AnimatedStyle<ViewStyle>;
  /** 自定义菜单内容样式（追加在浮层定位样式之后） */
  contentStyle?: StyleProp<ViewStyle>;
  scrollContentStyle?: StyleProp<ViewStyle>;
  /** Optional visual layer rendered behind menu rows. */
  panelBackground?: ReactNode;
  /**
   * 浮层最大高度（min(固定上限 DROPDOWN_MAX_HEIGHT, 触发侧可用空间)：菜单超过上限
   * 级别才滚动，可用空间更小时物理放不下才滚动）
   */
  dropdownMaxHeight: number;
  /** 浮层定位样式（positioning.computeDropdownPosition 解算） */
  dropdownPosition: ViewStyle;
  /** 键盘优先收起：返回 true 表示本次触摸已被消费，调用方应中止关闭流程 */
  dismissKeyboardIfNeeded: () => boolean;
  /** 自定义底部内容（滚动区外，贴浮层底边） */
  footer?: ReactNode;
  /** 自定义头部内容（滚动区内首行） */
  header?: ReactNode;
  /** 弹层顶部固定插槽（滚动区上方、不随列表滚动，供搜索框等；见 types.ts 契约） */
  pinnedHeader?: ReactNode;
  /** item 标题默认行数（item.numberOfLines 优先） */
  itemNumberOfLines: number;
  /** 菜单项列表，null 表示分割线 */
  items?: (DropdownMenuItem | null)[];
  /**
   * 接口等待中的菜单项键（id/index，getMenuItemKey 同源；主组件按键下发）：命中行渲染
   * spinner 并禁点（对齐 web MenuItem loading）。按键而非引用匹配——调用方在等待期重建
   * items（新对象引用）不失配，spinner/禁用不闪灭。
   */
  loadingKey?: string | null;
  /**
   * 显式面板宽（px，自动宽度浮层由 DropdownMenu clamp 后下发）：undefined 不注入
   * width——未测量首帧走 styles.dropdown 的 minWidth 120 地板兜底。
   */
  panelWidth?: number;
  /** 内容测量层宽度上报（测量层 onLayout → 内容 intrinsic 宽，主组件据此算 panelWidth） */
  onContentMeasure?: (width: number) => void;
  /** 菜单内容最小横向画布宽度；用于窄屏页面桌面化内容横向查看。 */
  horizontalContentMinWidth?: number;
  /**
   * 是否渲染 Portal 级内容测量层（仅自动宽度浮层；fullWidth / matchTriggerWidth /
   * 显式 width / virtualized 定宽面板不渲染）。背景：ScrollView 是 overflow scroll
   * 容器，Yoga 不向上传播 intrinsic 宽（CSS §4.5 scroll 容器 auto-min = 0），浮层
   * 无法靠子内容自动撑开（真机实证：长标题面板塌 minWidth 120 截断）。测量层是与
   * 浮层同级的普通流内容（无 ScrollView、alignSelf flex-start），实测各行内容宽后
   * 由主组件显式下发 width。
   */
  showMeasureLayer?: boolean;
  /** 行布局上报：行 y 相对滚动内容，主组件据此定位选中项（展开时） */
  onItemLayout: (index: number, y: number) => void;
  /** 非阻塞输入候选不拦截浮层外的触摸。 */
  hideBackdrop?: boolean;
  /** 点击背板关闭菜单 */
  onClose: () => void;
  /** 点击 action 项 */
  onItemPress: (item: DropdownMenuActionItem) => void;
  /** 滚动容器 ref（打开时滚到首个带 icon 的行） */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 列表内任一 item 带 icon：所有 action 项统一预留图标槽 */
  showIconSlot: boolean;
  /** 触摸前是否应先收键盘（键盘可见且开启 dismissKeyboardFirst） */
  shouldDismissKeyboardFirst: () => boolean;
}

/** 测量层行副本纯展示（pointerEvents none），按压回调恒为空实现 */
const noopOnItemPress = () => {};

export function DropdownPanel({
  virtualized = false,
  contentReady = false,
  selectedItemIndex = -1,
  animatedStyle,
  contentStyle,
  scrollContentStyle,
  panelBackground,
  dropdownMaxHeight,
  dropdownPosition,
  dismissKeyboardIfNeeded,
  footer,
  header,
  pinnedHeader,
  itemNumberOfLines,
  items,
  loadingKey,
  onContentMeasure,
  onItemLayout,
  hideBackdrop = false,
  onClose,
  onItemPress,
  panelWidth,
  horizontalContentMinWidth,
  scrollRef,
  showIconSlot,
  showMeasureLayer = false,
  shouldDismissKeyboardFirst,
}: DropdownPanelProps) {
  const coordinateSpaceRef = useRef<ViewInstance>(null);
  const [portalRect, setPortalRect] = useState<TriggerRect | null>(null);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const measureCoordinateSpace = useMemoizedFn(() => {
    coordinateSpaceRef.current?.measureInWindow((x, y, width, height) => {
      if (width <= 0 || height <= 0) return;
      setPortalRect(previous => {
        if (
          previous &&
          previous.x === x &&
          previous.y === y &&
          previous.width === width &&
          previous.height === height
        ) {
          return previous;
        }
        return { x, y, width, height };
      });
    });
  });
  // Portal 异步挂载时由 onLayout 首测；锚点/窗口变化时同步重测实际定位平面。
  useLayoutEffect(() => {
    measureCoordinateSpace();
  }, [dropdownPosition, measureCoordinateSpace, windowHeight, windowWidth]);
  const windowPosition =
    StyleSheet.flatten([dropdownPosition, contentStyle]) ?? {};
  const localPosition = portalRect
    ? toPortalPosition(windowPosition, portalRect, {
        width: windowWidth,
        height: windowHeight,
      })
    : windowPosition;
  const renderVirtualItem = useMemoizedFn(
    ({ item, index }: ListRenderItemInfo<DropdownMenuItem | null>) => (
      <MenuItem
        index={index}
        item={item}
        itemNumberOfLines={itemNumberOfLines}
        loading={isItemLoading(item, index, loadingKey)}
        mode="menu"
        onItemPress={onItemPress}
        showIconSlot={showIconSlot}
      />
    ),
  );
  // FlatList 是 PureComponent：同 ID 回收/重建行也必须读到当前 loadingKey 与行配置。
  const extraData = useMemo(
    () => ({ loadingKey, itemNumberOfLines, showIconSlot }),
    [loadingKey, itemNumberOfLines, showIconSlot],
  );
  const menuBody = virtualized ? (
    <VirtualizedMenuList
      ready={contentReady}
      items={items}
      header={header}
      maxHeight={dropdownMaxHeight}
      selectedItemIndex={selectedItemIndex}
      renderItem={renderVirtualItem}
      extraData={extraData}
    />
  ) : (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps={hideBackdrop ? 'handled' : undefined}
      nestedScrollEnabled
      style={[styles.scrollView, { maxHeight: dropdownMaxHeight }]}
      contentContainerStyle={[styles.scrollContent, scrollContentStyle]}
    >
      {header}
      {items?.map((item, index) => (
        <MenuItem
          key={getMenuItemKey(item, index)}
          index={index}
          item={item}
          itemNumberOfLines={itemNumberOfLines}
          loading={isItemLoading(item, index, loadingKey)}
          mode="menu"
          onItemLayout={onItemLayout}
          onItemPress={onItemPress}
          showIconSlot={showIconSlot}
        />
      ))}
    </ScrollView>
  );
  const renderedMenuBody = horizontalContentMinWidth ? (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator
      style={[styles.horizontalScrollView, { maxHeight: dropdownMaxHeight }]}
      contentContainerStyle={{ minWidth: horizontalContentMinWidth }}
    >
      <View style={{ minWidth: horizontalContentMinWidth }}>{menuBody}</View>
    </ScrollView>
  ) : (
    menuBody
  );
  return (
    <Portal>
      <View
        ref={coordinateSpaceRef}
        collapsable={false}
        pointerEvents="box-none"
        style={StyleSheet.absoluteFill}
        onLayout={measureCoordinateSpace}
        testID="dropdown-menu-coordinate-space"
      >
        {!hideBackdrop && (
          <AppPressable
            testID="dropdown-menu-backdrop"
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (dismissKeyboardIfNeeded()) {
                return;
              }

              onClose();
            }}
          />
        )}
        <Animated.View
          onStartShouldSetResponderCapture={() => shouldDismissKeyboardFirst()}
          onResponderRelease={() => {
            dismissKeyboardIfNeeded();
          }}
          style={[
            styles.dropdown,
            localPosition,
            // 自动宽度浮层的显式宽（内容实测 clamp 后下发）；undefined 不注入，
            // 未测量首帧保留 styles.dropdown 的 minWidth 120 地板兜底
            panelWidth != null ? { width: panelWidth } : null,
            // The keyboard bound includes panel padding and fixed slots, not just the list.
            { maxHeight: dropdownMaxHeight },
            animatedStyle,
            // 首次实测前隐藏面板，避免窗口坐标短暂落在局部 Portal 的错误位置。
            !portalRect && { opacity: 0 },
          ]}
          pointerEvents={portalRect ? 'auto' : 'none'}
          testID="dropdown-menu-panel"
        >
          {panelBackground}
          {pinnedHeader}
          {renderedMenuBody}
          {(!virtualized || contentReady) && footer}
        </Animated.View>
        {showMeasureLayer ? (
          // Portal 级隐藏测量层：与浮层同级的普通流子节点（无 ScrollView），alignSelf
          // flex-start 按内容 max-content 收缩，宽度 = 各行 intrinsic 最大值（行自带
          // 水平 padding；divider/header/footer 一并计入）。opacity 0 + pointerEvents
          // none 不可见不可交互；collapsable=false 保证真实原生节点挂载、onLayout 可达
          //（opacity 0 视图默认可能被 RN 折叠优化移除，导致测量回调永不到达）。
          <View
            collapsable={false}
            onLayout={event =>
              onContentMeasure?.(event.nativeEvent.layout.width)
            }
            pointerEvents="none"
            style={styles.measureLayer}
            testID="dropdown-menu-measure-layer"
          >
            {pinnedHeader}
            {header}
            {items?.map((item, index) => {
              // 行副本剥离 testID：testID 是交互行的测试寻址锚点，副本保留会因 query
              // 多命中破坏既有用例；文案重复（measure 层 vs 浮层）由用例按需 within/getAllByText
              const measureItem =
                item && isActionItem(item)
                  ? { ...item, testID: undefined }
                  : item;
              return (
                <MenuItem
                  key={getMenuItemKey(item, index)}
                  index={index}
                  item={measureItem}
                  itemNumberOfLines={itemNumberOfLines}
                  loading={isItemLoading(item, index, loadingKey)}
                  mode="menu"
                  onItemPress={noopOnItemPress}
                  showIconSlot={showIconSlot}
                />
              );
            })}
            {footer}
          </View>
        ) : null}
      </View>
    </Portal>
  );
}
