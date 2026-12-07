/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉内容区容器（自 AppDrawer.tsx 拆出，行为不变）：默认 padding 布局、
 *              containerProps 解析（style / contentContainerStyle / bounces 分流）、自定义容器的
 *              Animated 包装（下拉关闭 onScroll 注入的前提）、下拉关闭的滚动容器手势 detector，
 *              以及 fill 模式下的 flex:1 包裹。
 *
 *              内容双区（children 即时区 / deferredContent 延迟区）由调用方解析后一并经
 *              children 传入，同处本容器内、顺序不变——容器的默认横边距对两区一视同仁，
 *              两区间距由消费方自理（见 AppDrawerProps.deferredContent）。
 */
import { type ComponentType, type ReactNode, useMemo } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import type { useNativeGesture } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import type { useAnimatedScrollHandler } from 'react-native-reanimated';

import { ScrollAnchor } from "../../atoms/ScrollAnchor";
import { VisibilityViewport } from "../viewport/VisibilityViewport";
import { useViewportScrollHandler } from "../viewport/useViewportScrollHandler";
import { sizes } from "../../../themes/appTheme";

export interface DrawerBodyProps {
  /** 内容区（调用方已按 deferContentMount / deferredContent / 关闭冻结规则解析成单节点流） */
  children?: ReactNode;
  /** 容器组件：默认 View，可换 ScrollView/AppKeyboardAwareScrollView/FlatList 等 */
  container?: ComponentType<Record<string, unknown>>;
  /** 传递给容器的属性（style → 内容样式；contentContainerStyle → 追加在默认 padding 之后） */
  containerProps?: Record<string, unknown>;
  /** 是否有标题头（有 → 内容顶部留 sizes.md，无 → 贴顶） */
  hasHeader: boolean;
  /** fill 模式（height / minHeight 固定）：内容区 flex:1 撑满 header 与 footer 之间 */
  fill: boolean;
  /** 内容区底部设备安全区（纯 inset，不含 sm 下限；基础间距 sizes.md 另加） */
  contentBottomInset: number;
  /** 内容区背景色，默认透明（透 drawerSurface 默认白底） */
  bodyBackgroundColor?: string;
  /** 下拉关闭是否启用（启用且自定义容器时向滚动容器注入 onScroll / scrollEventThrottle / bounces） */
  pullToCloseEnabled: boolean;
  /** 下拉关闭 onScroll worklet（写 scrollY SharedValue，UI 线程实时） */
  scrollHandler: ReturnType<typeof useAnimatedScrollHandler>;
  /** 滚动容器原生手势：与下拉 pan simultaneous，滚动到顶后可即时接管 */
  scrollNativeGesture: ReturnType<typeof useNativeGesture>;
}

export function DrawerBody(props: DrawerBodyProps) {
  return (
    <VisibilityViewport style={props.fill ? styles.bodyFill : styles.bodyAuto}>
      {notifyScroll => (
        <DrawerBodyContent {...props} notifyScroll={notifyScroll} />
      )}
    </VisibilityViewport>
  );
}

function DrawerBodyContent({
  children,
  container,
  containerProps,
  hasHeader,
  fill: shouldFillDrawerSurface,
  contentBottomInset,
  bodyBackgroundColor,
  pullToCloseEnabled,
  scrollHandler,
  scrollNativeGesture,
  notifyScroll,
}: DrawerBodyProps & { notifyScroll: () => void }) {
  // 内容区容器：默认 View（自带默认布局），可通过 container prop 换 ScrollView/KeyboardAwareScrollView/FlatList 等。
  // ScrollView 类必须作为 container 直接替换 View（而非作为 children 放在 View 内），
  // 否则带 padding 的外层 View 会影响滚动容器自身的高度/布局。
  // 传了自定义容器时包一层 Animated.createAnimatedComponent：useAnimatedScrollHandler 返回的是
  // workletEventHandler 对象（非函数），只有 Animated 组件能把它转成 onScroll 可调用监听并注册到
  // Reanimated 事件系统（UI 线程执行）；直接传给 RN ScrollView 会在滚动时 "Object is not a function"。
  // createAnimatedComponent 按 container 引用 memo 化，避免每帧重建导致容器重挂载。
  const BodyContainer = useMemo(
    () =>
      container !== undefined
        ? Animated.createAnimatedComponent(container)
        : View,
    [container],
  );
  const hasCustomContainer = container !== undefined;

  // 内容区默认布局：左右 sizes.md；顶部有 header 留间距、无则贴顶；底部基础间距 + 设备安全区
  const contentPaddingStyle: ViewStyle = {
    paddingHorizontal: sizes.md,
    paddingTop: hasHeader ? sizes.md : 0,
    paddingBottom: sizes.md + contentBottomInset,
  };
  // 默认 View：padding 走 style；自定义容器（ScrollView/FlatList）：padding 走 contentContainerStyle。
  // 调用方统一用 containerProps：style → View/ScrollView 容器样式；contentContainerStyle → ScrollView 内容样式（覆盖默认 padding）。
  // style/contentContainerStyle 已合并进 bodyStyle/内容样式，从透传 props 中剔除，避免与 style={bodyStyle} 重复声明。
  // containerProps.style → 内容样式：View 模式作为 View style；
  // ScrollView/FlatList 模式作为 contentContainerStyle（ScrollView 的 padding 语义所在）。
  // 调用方也可显式传 contentContainerStyle（追加在默认 padding 之后，可覆盖 paddingHorizontal 等）。
  const {
    style: containerStyleProp,
    contentContainerStyle: containerContentStyleProp,
    bounces: containerBounces,
    onScroll: callerOnScroll,
    onContentSizeChange: callerOnContentSizeChange,
    stickyHeaderIndices: containerStickyHeaderIndices,
    ...passthroughContainerProps
  } = (containerProps ?? {}) as {
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
    bounces?: boolean;
    onScroll?: unknown;
    onContentSizeChange?: (width: number, height: number) => void;
    stickyHeaderIndices?: number[];
  };
  const observedScrollHandler = useViewportScrollHandler(
    notifyScroll,
    callerOnScroll,
    pullToCloseEnabled ? scrollHandler : null,
  );
  // fill 模式下内容区需 flex:1 撑满 header/footer 之间，否则子 ScrollView(flex:1) 会因父无确定高度而塌缩为 0
  const fillFlex = shouldFillDrawerSurface ? { flex: 1 } : undefined;
  const bodyBackgroundColorStyle =
    bodyBackgroundColor !== undefined
      ? { backgroundColor: bodyBackgroundColor }
      : undefined;
  const bodyStyle: StyleProp<ViewStyle> = hasCustomContainer
    ? [fillFlex, bodyBackgroundColorStyle]
    : [
        contentPaddingStyle,
        fillFlex,
        bodyBackgroundColorStyle,
        containerStyleProp,
      ];
  const resolvedContainerProps = {
    ...passthroughContainerProps,
    // 消费方的吸顶索引**原样透传**：两个锚点都排在 children 末尾（absolute 定位，位置与
    // 顺序无关），不占子节点位次 → 不存在早年「锚点顶掉 index 0」的 +1 补偿需求
    ...(containerStickyHeaderIndices
      ? { stickyHeaderIndices: containerStickyHeaderIndices }
      : {}),
    ...(hasCustomContainer
      ? {
          onScroll: observedScrollHandler,
          onContentSizeChange: (width: number, height: number) => {
            notifyScroll();
            callerOnContentSizeChange?.(width, height);
          },
          scrollEventThrottle: containerProps?.scrollEventThrottle ?? 16,
          ...(containerBounces === undefined
            ? {}
            : { bounces: containerBounces }),
          contentContainerStyle: [
            contentPaddingStyle,
            containerStyleProp,
            containerContentStyleProp,
          ],
        }
      : {}),
    // 下拉关闭：向滚动容器注入 onScroll（worklet 写 scrollY.value，UI 线程实时）
    // + scrollEventThrottle（iOS 事件节流，滚动跟手）+ bounces=false
    // （禁用顶部橡皮筋，Drawer 接管时内容不会双重位移；调用方显式传 bounces 则尊重其选择）。
    // 仅 iPhone 底部抽屉（pullToCloseEnabled 已门控）；默认 View 容器无 onScroll 语义，不注入。
    ...(pullToCloseEnabled && hasCustomContainer
      ? {
          bounces: containerBounces ?? false,
        }
      : {}),
  };

  // body 内容节点：BodyContainer 恒定位置（GestureDetector 仅按 hasCustomContainer 恒渲染，
  // 不随 pullToCloseEnabled 条件切换）——否则 footerUploading 翻转 dismissable/onClose 时
  // pullToCloseEnabled 变化会导致包裹层结构切换 → BodyContainer 重挂载 → children（如
  // ManageMediaContent）卸载重挂载 → 表单态/上传态丢失（曾致 Manage media 点 Save 后预览丢失）。
  const bodyContent = (
    // 刻意的「渲染期包装组件」：BodyContainer 由上方 useMemo 按 container 引用缓存（引用不变则组件
    // 类型不变、不会重挂载），是「container 可换 ScrollView/FlatList 且需 Animated 包装承载 worklet
    // onScroll」的唯一表达方式，见其上方注释。
    // eslint-disable-next-line react-hooks/static-components -- 理由同上（引用稳定即无重挂载风险）
    <BodyContainer style={bodyStyle} {...resolvedContainerProps}>
      {/* 内容末尾挂**两个**滚动锚点：与屏幕层共用同一组 id，抽屉弹出后它就是最顶层，
          Maestro 的滚动天然作用在它上面（见 ScrollAnchor 文件头）。
          ⚠️ 锚点只覆盖本组件的内容区；AppDrawer 的 footer（ResolvedFooter）在 DrawerBody
          之外渲染、吸底常显，永远可见，底部锚点不得挪进 footer。
          ⚠️ 两个锚点都排末尾而非首尾各一：走 absolute（`top: 0`/`bottom: 0` 相对内容容器
          解析），位置与节点顺序无关，却能保住 children 原本的子节点索引（吸顶索引免补偿）。
          ⚠️ `container` 为 FlatList 时 RN 会忽略 children，这类抽屉拿不到锚点。 */}
      {children}
      <ScrollAnchor variant="top" />
      <ScrollAnchor variant="bottom" />
    </BodyContainer>
  );
  const bodyNode = hasCustomContainer ? (
    <GestureDetector gesture={scrollNativeGesture}>
      {bodyContent}
    </GestureDetector>
  ) : (
    bodyContent
  );

  // 主要内容区域：fill 模式下包裹 flex:1，撑满 header 与 footer 之间，保证 footer 贴底
  // 滚动容器外包一层 native 手势 detector（仅下拉关闭 + 自定义滚动容器时）：
  // 与下拉 pan simultaneous，滚动期间 pan 保持存活；detector 为 display:contents 不改布局
  return bodyNode;
}

const styles = StyleSheet.create({
  bodyAuto: { flexShrink: 1, minHeight: 0 },
  bodyFill: {
    flex: 1,
  },
});
