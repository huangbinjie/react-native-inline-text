/**
 * StackScreenContainer - StackDrawer 子屏幕的标准容器
 *
 * 抽取 AppDrawer 的容器特性（两边 sizes.md 边距 + 通栏 header + 内容 + footer），
 * 下放到每个子屏幕，使各 Screen 获得与单独使用 AppDrawer 一致的 UI。
 *
 * StackDrawer 模式下外层 AppDrawer 的 body padding 已清零（BODY_NO_PADDING），
 * 各 Screen 套本容器自管边距，统一行为、方便维护。
 *
 * - 默认 View，传 container={ScrollView} 开启滚动（padding 自动走 contentContainerStyle，滚动条贴边）
 * - 两边横边距按壳下发的断点值（`useStackDrawerHorizontalPadding`，2026-10-29 用户反馈
 *   「customize 左右边距未按大中小屏适配」整改）：FullScreenStackDrawer 传
 *   `useScreenHorizontalPadding()`——与 FullScreenDrawer/ScreenFrame 内容同源
 *   （iPhone 16 / iPad 竖屏 64 / 横屏自动扩边距居中封顶 972）；StackDrawer 底部弹层
 *   抽屉不包 Provider，回退 sizes.md(16)（与 AppDrawer body 默认一致，存量不变）
 * - 顶部间距自动派生（对齐 AppDrawer「有标题头 → 距头 sizes.md、无 → 贴顶」）：
 *   父级 StackDrawer 有标题（title/header 存在）且本屏未自管 header 时，默认
 *   paddingTop = sizes.md；否则 0。调用方已在 containerProps.style 显式写纵向
 *   padding（paddingTop/paddingVertical/padding）则不再注入 —— 手写优先、只填空
 *   不叠加。本屏传 header 时视为自管顶部间距，不自动加（header 自带与标题间距）。
 * - header/footer 可选：Screen 自管时传，不传则共用 StackDrawer 父级的 header/footer
 *
 * 下拉关闭仲裁接线：`container === ScrollView`（严格引用等值）时自动接线抽屉的
 * pull-to-close 仲裁（onScroll worklet 写抽屉侧 scrollY SV + 自建 native gesture
 * 与抽屉下拉 pan 建立 simultaneous 保活），恢复「滚到顶才接管」的设计意图。接线
 * 背景见 `../PullToCloseContext.tsx` 文件头。`AppKeyboardAwareScrollView` 与
 * `FlatList`（同为严格引用等值）同口径接线：KeyboardAware 自身不消费 onScroll
 * （键盘避让走 useFocusedInputHandler/useSmoothKeyboardHandler，与 onScroll 无关，
 * 注入无副作用），底层链路是 Reanimated.ScrollView；FlatList 的 onScroll 经
 * VirtualizedList 透传给内部 ScrollView。未知自定义容器（第三方滚动件等）无法
 * 断定其 onScroll 语义，保守不接线，行为与之前完全一致。
 */
import {
  type ComponentType,
  type ReactNode,
  createElement,
  useEffect,
  useMemo,
} from 'react';
import {
  FlatList,
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import {
  GestureDetector,
  useNativeGesture,
} from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import { AppFooter } from "../../footer/AppFooter";
import { AppKeyboardAwareScrollView } from "../../keyboard-accessories/AppKeyboardAwareScrollView";
import { useBottomSafeArea } from "../../../../hooks/useBottomSafeArea";
import { colors, sizes } from "../../../../themes/appTheme";

import { usePullToCloseWiring } from '../PullToCloseContext';
import {
  useStackDrawerHeaderVisible,
  useStackDrawerHorizontalPadding,
} from './StackDrawerContext';
import { StackScreenContentReadyProvider } from './StackScreenContentReadyProvider';

export interface StackScreenContainerProps {
  /** 内容 */
  children: ReactNode;
  /**
   * 容器组件：默认 View，传 ScrollView/AppKeyboardAwareScrollView/FlatList 开启滚动。
   * 三者（严格引用等值）自动接线抽屉下拉关闭仲裁；其他自定义容器不接线
   */
  container?: ComponentType<Record<string, unknown>>;
  /** 通栏 header（内容之上，不随滚动）。默认白底 + 壳级断点横边距 */
  header?: ReactNode;
  /** header 容器样式（覆盖默认白底 + 横边距） */
  headerStyle?: StyleProp<ViewStyle>;
  /** footer（内容之下，不随滚动） */
  footer?: ReactNode;
  /** footer 容器样式 */
  footerStyle?: StyleProp<ViewStyle>;
  /**
   * footer 顶部分割线 + 阴影（**同时开关**，默认 false）——语义对齐 AppDrawer 同名属性
   * （types.ts：两者是「footer 与内容分层」同一视觉意图的两个表现，合并单属性、
   * 阴影由 AppFooter 内按 border 派生 elevation，无需另传）。
   * 屏级 footer 默认无线无影；需要与抽屉级 footer 同形态时打开
   * （如 ScannerSearch 分页条，2026-10-22 评审）。
   */
  footerBorder?: boolean;
  /**
   * 容器属性（style → View/ScrollView 容器样式；contentContainerStyle → ScrollView 内容样式）。
   * 调用方统一用 style，StackScreenContainer 自动转换（与 AppDrawer containerProps 机制一致）。
   * 勿传 onScroll —— 三种可接线容器（ScrollView/AppKeyboardAwareScrollView/FlatList）
   * 接线时被下拉关闭仲裁注入覆盖。
   *
   * `container={FlatList}` 特殊口径（FlatList 不吃 children，VirtualizedList 用 cells
   * 覆盖 children 槽，同 `FlatListDrawer` 的 AppDrawer 形态）：children 传 null，
   * `data`/`renderItem`/`keyExtractor`/`List*Component` 等经本 containerProps 透传；
   * 其余 FlatList props（`keyboardShouldPersistTaps` 等）同样在此传入。
   */
  containerProps?: Record<string, unknown>;
}

/**
 * 内容区撑满（模块级常量，避免每次渲染重建）。横边距原同为模块级常量
 * `HORIZONTAL_PADDING`（写死 sizes.md），2026-10-29 起改断点值经
 * `useStackDrawerHorizontalPadding` 下发（见组件内 horizontalPaddingStyle 注释）。
 */
const FILL_FLEX: ViewStyle = { flex: 1 };

/**
 * 模块级 Animated 包装（组件体内 createAnimatedComponent 每次渲染产出新组件类型 →
 * React 按类型不同整棵重挂载，滚动位置/表单态丢失；模块级常量引用稳定，同
 * FlatListDrawer 的 BoundedDrawerFlatList 约定）。三种可接线滚动容器各一份：
 * Animated 包装负责把接线注入的 worklet onScroll（useAnimatedScrollHandler 产物，
 * workletEventHandler 对象）转成可调用监听——KeyboardAware 底层虽是
 * Reanimated.ScrollView，但经 ScrollViewWithBottomPadding/ClippingScrollView 多层
 * 包装，外层统一包 Animated 最稳；FlatList 同理（内部 VirtualizedList→ScrollView）。
 */
const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);
const AnimatedKeyboardAware = Animated.createAnimatedComponent(
  AppKeyboardAwareScrollView,
);
// RN FlatList 是抽象组件（AbstractComponent），与 container 的
// ComponentType<Record<string, unknown>> 逆变位不兼容（引用比较与 Animated 包装
// 两处都过不了类型），统一断言收口成常量（同 AppDrawer container 的收口先例）。
// 公开导出：消费方 container={FlatListContainer} 即零断言通过，且与接线判定的
// 引用等值自动成立（同一常量），勿在调用点自行断言 RN FlatList
export const FlatListContainer = FlatList as unknown as ComponentType<
  Record<string, unknown>
>;
const AnimatedFlatList = Animated.createAnimatedComponent(FlatListContainer);

/**
 * 下拉关闭仲裁接线：仅三种可接线滚动容器（严格引用等值）返回其 Animated 包装，
 * 其余（自定义容器/默认 View）返回 null。消除原嵌套三元。
 */
function resolveWiredContainer(
  container: ComponentType<Record<string, unknown>> | undefined,
): ComponentType<Record<string, unknown>> | null {
  if (container === ScrollView) return AnimatedScrollView;
  if (container === AppKeyboardAwareScrollView) return AnimatedKeyboardAware;
  if (container === FlatListContainer) return AnimatedFlatList;
  return null;
}

export function StackScreenContainer({
  children,
  container,
  header,
  headerStyle,
  footer,
  footerStyle,
  footerBorder = false,
  containerProps,
}: StackScreenContainerProps) {
  // 屏级 footer 的底部安全区由内核统一供给（AppDrawer 的 DrawerFooter 对抽屉级 footer
  // 传 bottomPadding 的等价物；limitMax=false 取真实 inset，无 home indicator 设备为 0
  // 只剩标准 paddingBottom）。此前缺失导致贴屏底 footer（如 ScannerSearch 分页条）压到
  // home indicator 上（2026-10-22 修复）。
  const footerBottomSafeArea = useBottomSafeArea({ limitMax: false });
  const BodyContainer = container ?? View;
  const hasCustomContainer = container !== undefined;

  // View 模式：padding 走 style；ScrollView 模式：padding 走 contentContainerStyle（滚动条贴边）
  const {
    style: containerStyleProp,
    bounces: callerBounces,
    ...passthroughProps
  } = (containerProps ?? {}) as {
    style?: StyleProp<ViewStyle>;
    bounces?: boolean;
  };

  // 下拉关闭仲裁接线：仅三种可接线滚动容器（严格引用等值，防第三方同名/自定义
  // 包装误接线——无法断定其 onScroll 语义）；其余（自定义容器/默认 View）不接线
  const wiring = usePullToCloseWiring();
  // 三种可接线容器的 Animated 包装选择（模块级常量，引用稳定）。GestureDetector
  // 包裹结构按此切换、不随 wiring.enabled 翻转（见 bodyContent 注释）。
  // 小写局部持有组件类型、经 createElement 渲染（避免渲染期大写局部组件触发
  // react-hooks/static-components：函数调用返回组件类型会被判定为「渲染期创建」）。
  const wiredContainer = resolveWiredContainer(container);
  // 子屏自建 native gesture（勿复用 AppDrawer 单例：Stack 多屏并存时同一 gesture
  // 挂多个 detector 触发 RNGH v3 attachment guard）。simultaneousWith 单向声明
  // 引用抽屉下拉 pan 即生效（native 侧 shouldRecognizeSimultaneously 双向查询；
  // tag 先于挂载分配，「先建关系后挂载」安全）
  const scrollNativeGesture = useNativeGesture(
    useMemo(
      () => ({
        enabled: wiring?.enabled ?? false,
        simultaneousWith: wiring ? [wiring.pullGesture] : [],
      }),
      [wiring],
    ),
  );

  // 仅新屏挂载时复位：新宿主从 0 开始；wiring 因内容展开/手势启停换引用不是回顶，
  // 不能依赖整个对象清零。AppDrawer 仅在宿主实际销毁后兜底复位；pop 回退不清零，
  // 因为保留的回退屏可能仍在半途，伪造 0 会让下拉错误接管。
  const resetScroll = wiring?.resetScroll;
  useEffect(() => {
    resetScroll?.();
  }, [resetScroll]);

  // 自动顶部间距：父级 StackDrawer 有标题头且本屏未自管 header 时补 sizes.md，
  // 无标题/自管 header → 不补（header 自带间距）。
  // 调用方已显式写纵向 padding（含 padding/paddingVertical 简写）时不注入 ——
  // RN flatten 中简写与具体属性共存时的裁决顺序不可依赖，直接整体让位手写值。
  const hasOwnHeader = header != null;
  const flattenedUserStyle = containerStyleProp
    ? StyleSheet.flatten(containerStyleProp)
    : null;
  const hasExplicitVertical =
    flattenedUserStyle != null &&
    (flattenedUserStyle.paddingTop !== undefined ||
      flattenedUserStyle.paddingVertical !== undefined ||
      flattenedUserStyle.padding !== undefined);
  const headerVisible = useStackDrawerHeaderVisible();
  const autoTop: ViewStyle | undefined =
    !hasOwnHeader && headerVisible && !hasExplicitVertical
      ? { paddingTop: sizes.md }
      : undefined;

  // 断点横边距（原写死 sizes.md，2026-10-29 用户反馈整改）：壳级经 Context 下发——
  // FullScreenStackDrawer 传 useScreenHorizontalPadding()（FullScreenDrawer/ScreenFrame
  // 同源断点值：iPhone 16 / iPad 竖屏 64 / 横屏自动扩边距居中封顶 972）；StackDrawer
  // 不包 Provider，hook 缺省回退 sizes.md（底部弹层抽屉与 AppDrawer body 口径不变）。
  // 值只随横竖屏翻转变化，useMemo 保样式引用稳定（同模块级常量意图）
  const horizontalPadding = useStackDrawerHorizontalPadding();
  const horizontalPaddingStyle = useMemo<ViewStyle>(
    () => ({ paddingHorizontal: horizontalPadding }),
    [horizontalPadding],
  );

  const bodyStyle = hasCustomContainer
    ? FILL_FLEX
    : [horizontalPaddingStyle, autoTop, FILL_FLEX, containerStyleProp];

  // 下拉关闭仲裁接线：与 AppDrawer 直接消费 container 的注入行为一致
  // （worklet onScroll 写抽屉侧 scrollY SV + 16ms 事件节流 + 默认禁顶部橡皮筋；
  // 调用方显式传 bounces 则尊重）。enabled=false 时不注入（modal 等场景无仲裁），
  // 但可接线容器场景下调用方显式传的 bounces 原样回填 —— bounces 在上方
  // 统一解构剥离（防与接线注入键冲突），不回填会被静默吃掉（2026-10-26 回归补）
  const scrollWiringProps: Record<string, unknown> = {};
  if (wiredContainer) {
    if (wiring?.enabled) {
      scrollWiringProps.onScroll = wiring.scrollHandler;
      scrollWiringProps.scrollEventThrottle = 16;
      scrollWiringProps.bounces = callerBounces ?? false;
    } else {
      scrollWiringProps.bounces = callerBounces;
    }
  }

  const resolvedProps = {
    ...passthroughProps,
    ...(hasCustomContainer
      ? {
          contentContainerStyle: [
            horizontalPaddingStyle,
            autoTop,
            containerStyleProp,
          ],
        }
      : {}),
    ...scrollWiringProps,
  };

  // 结构恒定：GestureDetector/Animated 包装仅按容器类型（WiredContainer 有无）
  // 切换，不随 wiring.enabled 翻转切换包裹结构——否则 dismissable/footer 翻转
  // pullToCloseEnabled 时包裹层结构变化 → 容器重挂载 → 滚动位置/表单态丢失（同
  // AppDrawer bodyNode 注释的历史坑）。enabled=false 时 detector 内是惰性手势，
  // 无行为差异
  const bodyContent = wiredContainer ? (
    <GestureDetector gesture={scrollNativeGesture}>
      {createElement(
        wiredContainer,
        { style: bodyStyle, ...resolvedProps },
        children,
      )}
    </GestureDetector>
  ) : (
    <BodyContainer style={bodyStyle} {...resolvedProps}>
      {children}
    </BodyContainer>
  );

  return (
    <StackScreenContentReadyProvider>
      <View style={styles.root}>
        {header != null ? (
          <View style={[styles.header, horizontalPaddingStyle, headerStyle]}>
            {header}
          </View>
        ) : null}
        {bodyContent}
        {footer != null ? (
          // 子屏 footer 与 AppDrawer footer 共用 AppFooter 底座（白底/横边距/顶部间距
          // 收敛到同一实现）+ 底部安全区（见 footerBottomSafeArea 注释）。
          // 横边距对齐本容器断点横边距（horizontalPaddingStyle）与 header；
          // 默认不画分割线、无阴影（对齐抽屉 footerBorder 默认 false），
          // footerBorder 打开时分割线 + 阴影同开（阴影由 AppFooter 按 border 派生
          // elevation），形态与抽屉级 footer 一致（如 ScannerSearch 分页条）。
          <AppFooter
            border={footerBorder}
            horizontalPadding={horizontalPadding}
            bottomSafeArea={footerBottomSafeArea}
            style={footerStyle}
          >
            {footer}
          </AppFooter>
        ) : null}
      </View>
    </StackScreenContentReadyProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // 屏级 header 底色（横边距随壳下发的断点值，见 horizontalPaddingStyle 注释）
  header: {
    backgroundColor: colors.white.a100,
  },
});
