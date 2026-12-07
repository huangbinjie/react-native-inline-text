/**
 * @author zhengzhu
 * @date 2026-09-10
 * @description 基于 AppDrawer 的虚拟化列表抽屉：内容区用 FlatList 承载数据列表
 *   （选择列表/长列表抽屉的统一入口），AppDrawer 向自定义滚动容器注入 onScroll worklet，
 *   iPhone 下拉关闭的「滚到顶才接管」仲裁保持。
 *
 * 实现要点（历史坑，勿回退）：
 *  - FlatList 不吃 children（AppDrawer 会把 children 塞给滚动容器），因此 data/renderItem
 *    等经 containerProps 传入（AppDrawer children 传 null）
 *  - maxHeight 钳在列表容器本体（BoundedDrawerFlatList 的 style）：不能放
 *    contentContainerStyle——那会把 contentSize 一并钳到与 viewport 相等，配合 AppDrawer
 *    注入的 bounces=false，iOS ScrollView 无可滚距离（列表滚不动的根因）
 *  - 自适应模式 maxHeight 恒在 style 数组最末（[props.style, listStyle, {maxHeight}]），不可被
 *    listStyle 覆盖；listStyle 是 FlatList 本体（viewport）样式通道（卡片外观/边距/
 *    flexShrink），经 containerProps 传入后由 BoundedDrawerFlatList 解构剥离，不落到
 *    FlatList 的非法 prop 上
 *  - flatListRef 映射为 Animated 容器的正常 ref；Bounded 必须透传 Animated 注入的 ref，
 *    不能另用业务 ref 覆盖。Animated 同时保存原生实例并转发业务 ref；丢失内部实例会让
 *    更新后的 scroll worklet 失去原生事件绑定，错误地把非顶部判为 0。React 19 无需 forwardRef。
 *  - height=null：短列表内容自适应不滚动；长列表钳制到 LIST_MAX_HEIGHT_RATIO × 屏高后
 *    FlatList windowing 虚拟化生效；0.7 ≈ AppDrawer auto-height 上限 0.85 扣除
 *    header(48) + subHeader + 内容 padding 后的列表区等效值。
 *  - 固定 height：viewport flex:1 填满父 body，不再叠 70% 上限；无 footer 时一直到抽屉底。
 *  - BoundedDrawerFlatList 模块级定义保持引用稳定：AppDrawer 挂载时按 container 引用
 *    memo 化 Animated 包装（createAnimatedComponent），引用漂移会导致容器重挂载
 *  - 默认双区：ListHeaderComponent（说明/查询/筛选）即时；data、列表尾区和吸底 footer
 *    共用抽屉动画 gate。只在 Portal 内读取信号，不延迟查询，不新建计时器。
 *  - 默认横边距（2026-11-05 恢复设计口径）：内容区 padding 走 DrawerBody 默认（左右
 *    sizes.md / 有 header 顶距 / 底部安全区），listContainer 不再代消费方清零——0 边距是
 *    2026-09-10 抽取时随 DropdownMenu 通栏菜单带入的私有决定，曾迫使每个业务消费方各自
 *    显式补回 16。个别通栏业务（菜单行贴边、Checkout 表单预览真通栏）由消费方显式覆盖
 *    contentContainerStyle 的 paddingHorizontal: 0，基础组件保持中性默认。
 *  - footerBorder 默认 true（分割线 + 阴影同开）：2026-11-03 用户口径「涉及列表的抽屉
 *    不分全屏与否 footer 阴影都要开」。AppDrawer 族裸默认仍是 false opt-in，显式传
 *    false 可关；FlatListFullscreenDrawer（全屏列表）由 FullScreenDrawer 默认 true 覆盖。
 *
 * 消费方：DropdownMenu drawer 分支（选择菜单）、AvailableGuestsDrawer（Add from my guests
 * 长列表勾选抽屉）等。
 */
import { useMemoizedFn } from 'ahooks';
import {
  type ComponentType,
  type Ref,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  type FlatList,
  type FlatListProps,
  type ListRenderItem,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';

import { AppFlatList } from "../../atoms/ui/flat-list/AppFlatList";
import { useSelectedItemScroll } from "../../atoms/ui/flat-list/useSelectedItemScroll";
import {
  AppDrawer,
  type AppDrawerProps,
} from "./AppDrawer";
import { useScreenContentReady } from "../../templates/screen-frame/useContentReady";

const LIST_MAX_HEIGHT_RATIO = 0.7;
const EMPTY_DRAWER_ITEMS: readonly never[] = [];

type FlatListPropsOf<T> = FlatListProps<T>;

/** BoundedDrawerFlatList 内部专有 prop：经 containerProps 传入、解构消费后剥离（不落到 FlatList） */
interface DrawerListInternals<T> {
  listComponent?: ComponentType<FlatListProps<T> & { ref?: Ref<FlatList<T>> }>;
  /** FlatList 本体（viewport）样式：卡片外观/边距/flexShrink 等；自适应 maxHeight / 固定高度 fill 约束恒在其后 */
  listStyle?: StyleProp<ViewStyle>;
  /** Reanimated 注入的原生实例 ref，必须原样透传才能将滚动事件绑定到正确的 native tag。 */
  ref?: Ref<FlatList<T>>;
  deferRows?: boolean;
  /** 固定高度由 DrawerBody 约束 viewport；仅自适应抽屉使用屏高比例上限。 */
  fillViewport?: boolean;
  selectedItemIndex?: number;
  selectedItemViewPosition?: number;
  selectedItemScrollAnimated?: boolean;
  visible?: boolean;
  openAnimationFinished?: boolean;
}

export interface FlatListDrawerProps<T> extends Pick<
  AppDrawerProps,
  | 'footerBorder'
  | 'footerDirection'
  | 'modal'
  | 'maxHeightPercentage'
  | 'onOpened'
  | 'pullToClose'
  | 'dismissKeyboardOnOpen'
  | 'dismissKeyboardOnTouch'
  // 整抽屉主题化（如 Checkout 表单预览随店铺主题染色）：表面底色走 style、
  // 标题与关闭图标走 headerTitle/headerIconColor，经 restProps 透传 AppDrawer
  | 'style'
  | 'header'
  | 'headerTitle'
  | 'headerIconColor'
> {
  visible: boolean;
  onClose: () => void;
  title?: string;
  height?: AppDrawerProps['height'];
  footer?: AppDrawerProps['footer'];
  destroyOnClose?: boolean;
  /** 默认 true：数据行/尾区/footer 等开启动画结束；固定短菜单可显式关闭。 */
  deferRows?: boolean;
  /** 打开时定位到该 data 行（含分组/分割行）；等待真实 onOpened 事件和布局，未传则不自动滚动。 */
  selectedItemIndex?: number;
  /** 选中行在视口内的位置：0 顶部/左侧、0.5 居中、1 底部/右侧；默认沿用回顶逻辑。 */
  selectedItemViewPosition?: number;
  /** 选中项定位使用原生平滑滚动；默认 false，仍等待抽屉开启动画完成。 */
  selectedItemScrollAnimated?: boolean;
  data: FlatListPropsOf<T>['data'];
  renderItem: FlatListPropsOf<T>['renderItem'];
  keyExtractor?: FlatListPropsOf<T>['keyExtractor'];
  ListHeaderComponent?: FlatListPropsOf<T>['ListHeaderComponent'];
  ListFooterComponent?: FlatListPropsOf<T>['ListFooterComponent'];
  ListEmptyComponent?: FlatListPropsOf<T>['ListEmptyComponent'];
  ItemSeparatorComponent?: FlatListPropsOf<T>['ItemSeparatorComponent'];
  extraData?: FlatListPropsOf<T>['extraData'];
  /** AppDrawer subHeader 透传：标题之下、列表之上的固定区域（不随列表滚动） */
  subHeader?: AppDrawerProps['subHeader'];
  subHeaderStyle?: AppDrawerProps['subHeaderStyle'];
  /** FlatList 本体（viewport）样式：卡片外观（背景/描边/圆角/overflow/边距/flexShrink） */
  listStyle?: StyleProp<ViewStyle>;
  /** 追加到 AppDrawer 默认 contentContainerStyle 末位（可覆盖默认 padding） */
  contentContainerStyle?: FlatListPropsOf<T>['contentContainerStyle'];
  /** 底层 FlatList 的显式 ref（scrollToOffset 等命令式操作） */
  flatListRef?: Ref<FlatList<T>>;
  /** 替换列表实现（如 FlatList 拖拽适配），保留抽屉门控、布局及原生列表 ref。 */
  listComponent?: DrawerListInternals<T>['listComponent'];
  /** 其余 FlatList props 透传（keyboardShouldPersistTaps / showsVerticalScrollIndicator 等）。
      data/renderItem/keyExtractor/List*Component/extraData/ref/onScroll/scrollEventThrottle/
      bounces/style/contentContainerStyle 由专用 props 与 AppDrawer 收口，此处传入无效 */
  containerProps?: Omit<
    Partial<FlatListPropsOf<T>>,
    | 'data'
    | 'renderItem'
    | 'keyExtractor'
    | 'ListHeaderComponent'
    | 'ListFooterComponent'
    | 'ListEmptyComponent'
    | 'ItemSeparatorComponent'
    | 'extraData'
    | 'ref'
    | 'onScroll'
    | 'scrollEventThrottle'
    | 'bounces'
    | 'style'
    | 'contentContainerStyle'
  >;
}

/**
 * 列表容器：maxHeight 钳在 FlatList 本体（style）。不能放 contentContainerStyle——
 * 那会把 contentSize 一并钳到与 viewport 相等，配合 AppDrawer 注入的 bounces=false，
 * iOS ScrollView 无可滚距离（列表滚不动的根因）。
 * 模块级定义保持引用稳定：AppDrawer 按 container 引用 memo 化 Animated 包装，
 * 引用漂移会导致容器重挂载。
 */
function BoundedDrawerFlatList<T>({
  listComponent: ListComponent = AppFlatList,
  listStyle,
  deferRows = true,
  fillViewport = false,
  selectedItemIndex = -1,
  selectedItemViewPosition,
  selectedItemScrollAnimated,
  visible = false,
  openAnimationFinished = false,
  ref,
  data,
  renderItem,
  ListFooterComponent,
  ListEmptyComponent,
  ...restProps
}: FlatListProps<T> & DrawerListInternals<T>) {
  const { height: screenHeight } = useWindowDimensions();
  // 自定义 container 在 Portal 内、抽屉 Provider 下；不能在 FlatListDrawer 外壳读页面 gate。
  const drawerReady = useScreenContentReady();
  const ready = !deferRows || drawerReady;
  const listRef = useRef<FlatList<T>>(null);
  // 向 Animated 注入的 ref 暴露同一个原生列表实例，保留滚动事件绑定与业务 ref。
  // 真实列表已在子树提交中挂载，再由 layout effect 暴露实例。
  useImperativeHandle(ref, () => listRef.current!, []);
  const { tryScrollToSelected, handleLayout, handleScrollToIndexFailed } =
    useSelectedItemScroll({
      listRef,
      ready: ready && visible && openAnimationFinished,
      selectedItemIndex,
      viewPosition: selectedItemViewPosition,
      animated: selectedItemScrollAnimated,
      itemCount: data?.length ?? 0,
    });
  const renderRow = useMemoizedFn<ListRenderItem<T>>(info => (
    <View onLayout={tryScrollToSelected}>{renderItem?.(info)}</View>
  ));
  return (
    <ListComponent
      {...restProps}
      ref={listRef}
      data={ready ? data : EMPTY_DRAWER_ITEMS}
      renderItem={selectedItemIndex >= 0 ? renderRow : renderItem}
      onLayout={event => {
        restProps.onLayout?.(event);
        handleLayout();
      }}
      onContentSizeChange={(width, height) => {
        restProps.onContentSizeChange?.(width, height);
        tryScrollToSelected();
      }}
      onViewableItemsChanged={info => {
        restProps.onViewableItemsChanged?.(info);
        tryScrollToSelected();
      }}
      onScrollToIndexFailed={info => {
        restProps.onScrollToIndexFailed?.(info);
        handleScrollToIndexFailed(info);
      }}
      ListFooterComponent={ready ? ListFooterComponent : undefined}
      // 真实 loading/空态是轻量反馈、保持即时；仅门控暂时清空已有行时不可闪假空态。
      ListEmptyComponent={
        ready || !data?.length ? ListEmptyComponent : undefined
      }
      // 固定高度填满 DrawerBody 的剩余空间，不能再叠 auto-height 的 70% 屏高上限，
      // 否则列表底下留下不可滚动的空洞。auto-height 仍仅钳 viewport、绝不钳 contentSize。
      style={[
        restProps.style,
        listStyle,
        fillViewport
          ? styles.fillViewport
          : { maxHeight: screenHeight * LIST_MAX_HEIGHT_RATIO },
      ]}
    />
  );
}

export function FlatListDrawer<T>({
  visible,
  onClose,
  onOpened,
  title,
  height = null,
  footer,
  // 列表抽屉 footer 默认开分割线 + 阴影（AppDrawer 族本身仍默认 false opt-in）：
  // 2026-11-03 用户口径「只要是涉及列表的抽屉，不管全屏还是非全屏，footer 一定都要开
  // footer 阴影」——本组件是列表抽屉统一入口，默认值在此收口（与 FullScreenDrawer 族
  // 页面级默认 true 同向），个别消费方显式传 false 仍可关。
  footerBorder = true,
  destroyOnClose,
  deferRows = true,
  selectedItemIndex,
  selectedItemViewPosition,
  selectedItemScrollAnimated,
  data,
  renderItem,
  keyExtractor,
  ListHeaderComponent,
  ListFooterComponent,
  ListEmptyComponent,
  ItemSeparatorComponent,
  extraData,
  subHeader,
  subHeaderStyle,
  listStyle,
  contentContainerStyle,
  flatListRef,
  listComponent,
  containerProps,
  ...restProps
}: FlatListDrawerProps<T>) {
  const [openAnimationFinished, setOpenAnimationFinished] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (prevVisible !== visible) {
    setPrevVisible(visible);
    setOpenAnimationFinished(false);
  }
  const handleOpened = useMemoizedFn(() => {
    // 选中项定位独立于数据行 gate 的计时器，必须等抽屉自身动画正常完成。
    if (visible) {
      setOpenAnimationFinished(true);
      onOpened?.();
    }
  });
  return (
    <AppDrawer
      {...restProps}
      destroyOnClose={destroyOnClose}
      deferFooter={deferRows}
      footer={footer}
      footerBorder={footerBorder}
      height={height}
      onClose={onClose}
      onOpened={handleOpened}
      title={title}
      visible={visible}
      subHeader={subHeader}
      subHeaderStyle={subHeaderStyle}
      // AppDrawer container 声明为 ComponentType<Record<string, unknown>>，FlatList
      // 必填 data/renderItem 与该逆变位不兼容；实际经 containerProps 传入，故断言
      container={BoundedDrawerFlatList as never}
      containerProps={{
        ...containerProps,
        nestedScrollEnabled: true,
        style: styles.listContainer,
        contentContainerStyle,
        listStyle,
        ref: flatListRef,
        listComponent,
        deferRows,
        fillViewport: height != null,
        selectedItemIndex,
        selectedItemViewPosition,
        selectedItemScrollAnimated,
        visible,
        openAnimationFinished,
        data,
        renderItem,
        keyExtractor,
        ListHeaderComponent,
        ListFooterComponent,
        ListEmptyComponent,
        ItemSeparatorComponent,
        extraData,
      }}
    >
      {null}
    </AppDrawer>
  );
}

const styles = StyleSheet.create({
  // 只承担 viewport 收缩钳制；横向 padding 不在此清零——抽屉 body 默认横边距
  // （DrawerBody contentPaddingStyle 的 sizes.md）是全仓设计口径，通栏业务由消费方
  // 显式覆盖 contentContainerStyle（见头部「默认横边距」注释）。
  listContainer: {
    flexGrow: 0,
  },
  fillViewport: {
    flex: 1,
    maxHeight: undefined,
  },
});
