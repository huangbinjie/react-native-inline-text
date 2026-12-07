/**
 * AppDrawer - 底部抽屉组件
 *
 * 创建日期：2025-01-05
 * 作者：AI Assistant
 * 描述：底部滑出的抽屉组件，支持返回按钮和标题居中
 *
 * ## 文件组织
 * 本文件只留组件主体与组装（尺寸派生 / 内容时序 / 手势取用 / header·body·footer 编排），
 * 其余按职责拆为同目录兄弟文件（2026-09-20 第二轮拆分，行为不变）：
 * - `DrawerShell.tsx` — 外壳渲染层：Portal + 下拉接线 Provider + 遮罩/抽屉壳/抽屉表面 +
 *   下拉手势与内容容器 + Done 键盘附件
 * - `DrawerHeader.tsx` — 头部区域：自定义 `header` 插槽优先，否则自动头部 + 可选下边框
 * - `DrawerBody.tsx` — 内容区：默认 padding、containerProps 解析（style/contentContainerStyle/
 *   bounces 分流）、自定义容器的 Animated 包装、滚动容器手势 detector、fill 模式包裹
 * - `DrawerFooter.tsx` — footer 块：函数形式求值 + 空值不渲染 + AppFooter 宿主语义
 * - `useDrawerMetrics.ts` — 尺寸/设备派生量（高度解析、iPad 默认 modal、footer 底部边距、
 *   内容区底部 inset、左右内缩、modal 宽度）
 * - `useDrawerAnimation.ts` — 开关动画（动画值 + 派生高度 + 动画样式 + visible 驱动的 effect）
 * - 更早一轮拆分：`types.ts` / `DrawerBackground.tsx` / `DrawerHeaderRow.tsx` /
 *   `useDrawerContentLifecycle.ts` / `useDrawerKeyboardHandlers.ts` / `usePullToCloseGesture.ts` /
 *   `pullToClose.ts` / `PullToCloseContext.tsx`
 */
import { useAtomValue } from 'jotai';
import { useCallback, useEffect, useMemo } from 'react';
import {
  type GestureResponderEvent,
  Keyboard,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ScreenContentReadyContext } from "../../templates/screen-frame/useContentReady";
import { screenFooterAtom } from "../../templates/screenFooterAtoms";
import { OVERLAY_ANIMATION_DURATION } from "../../../constants/layout";
import { IS_IOS } from "../../../constants/platform";
import { colors, sizes } from "../../../themes/appTheme";

import { DrawerBody } from './DrawerBody';
import { DrawerFooter, type DrawerFooterProps } from './DrawerFooter';
import { DrawerHeader } from './DrawerHeader';
import { DrawerShell } from './DrawerShell';
import { resolveDrawerHeaderPolicy } from './drawerHeaderPolicy';
import type { AppDrawerProps } from './types';
import { useDrawerAnimation } from './useDrawerAnimation';
import { useDrawerContentLifecycle } from './useDrawerContentLifecycle';
import { useDrawerKeyboardHandlers } from './useDrawerKeyboardHandlers';
import { useDrawerMetrics } from './useDrawerMetrics';
import { usePullToCloseGesture } from './usePullToCloseGesture';

export type { AppDrawerProps };

/**
 * AppDrawer（薄壳）：透传给 `AppDrawerImpl`。
 *
 * ⚠️ **footer 注入**：与 `ScreenFrame` 同一机制（`useScreenFooter`）——children 内的组件
 * 可经 `useScreenFooter().setFooter(node)` 向本抽屉的 footer 位注入 UI，卸载自动收回。
 * 存在此能力是为了让**状态能放进 children**（从而随 `destroyOnClose` 一起销毁，见
 * `types.ts` 的 destroyOnClose 说明）：footer 往往依赖 children 的 state（如 Save 按钮的
 * loading、Send 按钮的 disabled），若状态只能留在调用方外壳，就永远无法被销毁。
 * `footer` prop 优先级更高（显式传入时不看注入）。
 *
 * ⚠️ **注入作用域不在此层提供，而在 `DrawerShell` 的 Portal 内部**：children 经 Portal 在
 * PortalHost 处重渲染，Portal 之外的 Provider 对它们不可达（结构性原因详见 `DrawerShell`
 * 头部结构契约）。本组件因此无需再包 ScopeProvider。
 */
export function AppDrawer(props: AppDrawerProps) {
  return <AppDrawerImpl {...props} />;
}

function AppDrawerImpl(props: AppDrawerProps) {
  const {
    visible,
    children,
    background,
    backgroundGradient,
    onClose,
    onOpened,
    onClosed,
    dismissable = true,
    pullToClose = true,
    dismissKeyboardOnOpen = false,
    dismissKeyboardOnTouch = false,
    style,
    overlayStyle,
    shadowStyle,
    placement = 'bottom',
    animationDuration = OVERLAY_ANIMATION_DURATION,
    maxHeightPercentage: maxHeightPercentageProp,
    destroyOnClose = true,
    deferContentMount = true,
    deferredContent,
    deferFooter = false,
    height = '90%',
    minHeight,
    width,
    title,
    headerTitle,
    header,
    headerLeft,
    showCloseButton = true,
    headerIconColor,
    subHeader,
    subHeaderStyle,
    footerBorder = false,
    footerElevation,
    footerDirection = 'column',
    footerPaddingTop = sizes.sm,
    footer,
    footerStyle,
    bodyBackgroundColor,
    container,
    reverseContent = false,
    containerProps,
    showHeaderBorder = false,
    headerBorderColor = colors.shades[100],
    modal: modalProp,
    zIndex: customZIndex,
  } = props;

  // 尺寸/设备派生量（高度解析 / iPad 默认 modal / footer 底部边距 / 内容区底部 inset /
  // 左右内缩 / modal 宽度）统一走 useDrawerMetrics，见其文件头注释
  const {
    screenHeight,
    computedHeight,
    computedMinHeight,
    maxHeightPercentage,
    modal,
    footerBottomPadding,
    contentBottomInset,
    horizontalInset,
    modalWidth,
  } = useDrawerMetrics({
    placement,
    height,
    minHeight,
    maxHeightPercentage: maxHeightPercentageProp,
    modal: modalProp,
  });

  // 下拉关闭启用条件：底部非 modal 抽屉（iPhone 默认形态；iPad 默认 modal 弹窗 + 顶部抽屉不适用）。
  // 需 onClose + dismissable（不可关闭/禁止点遮罩关闭时不响应下拉）。与是否传滚动容器无关——
  // 无滚动容器（默认 View）时 Drawer 直接接管下拉；有滚动容器时按 scrollY 实时判断接管时机。
  const pullToCloseEnabled =
    pullToClose &&
    placement === 'bottom' &&
    !modal &&
    IS_IOS &&
    Boolean(onClose) &&
    dismissable;

  // 内容生命周期（销毁 / 首帧延迟 / 下部延迟区）统一走共享 hook，见其文件头注释
  const {
    shouldRenderContent,
    renderedBody,
    renderedDeferred,
    renderedContainerProps,
    showDeferredContent,
  } = useDrawerContentLifecycle({
    visible,
    animationDuration,
    destroyOnClose,
    deferContentMount,
    children,
    deferredContent,
    containerProps,
  });
  // footer 是否随重区一起就绪：deferredContent（JSX 双区）或 deferFooter（虚拟列表数据面）
  // 都读取同一个动画 gate，避免 footer 先到；普通短表单仍保持即时渲染。
  const footerReady = !(deferredContent || deferFooter) || showDeferredContent;

  // 开关动画（动画值 + 动画样式 + visible 驱动的 effect）走 useDrawerAnimation，见其文件头注释
  const { translateY, animatedDrawerStyle, animatedOverlayStyle } =
    useDrawerAnimation({
      visible,
      modal,
      placement,
      screenHeight,
      animationDuration,
      computedHeight,
      computedMinHeight,
      maxHeightPercentage,
      onOpened,
      onClosed,
    });

  // 处理头部关闭按钮点击
  const handleClose = useCallback(() => {
    if (onClose) {
      onClose();
    }
  }, [onClose]);

  const handleDismiss = useCallback(() => {
    // 先强制收起键盘（比 Keyboard.dismiss 更彻底）
    const activeInput = TextInput.State.currentlyFocusedInput();
    if (activeInput) {
      activeInput.blur();
    }
    // 关闭门控：dismissable 之外，modal 弹窗（iPad 默认形态）点遮罩不关闭——2026-11-06 用户口径
    // 「iPad 弹窗模式时点击遮罩区域不要自动触发 close」，modal 下仅保留上面的收键盘；
    // 关闭走头部关闭按钮 / footer 按钮。下拉关闭在 modal 下本就不启用（pullToCloseEnabled
    // 要求 !modal），不受本门控影响；贴底抽屉（iPhone / modal={false}）维持点遮罩关闭。
    if (dismissable && !modal) {
      handleClose();
    }
  }, [dismissable, handleClose, modal]);

  // 下拉关闭手势（跟手/惯性/让位链）整体在 usePullToCloseGesture，见其文件头注释
  const {
    pullToCloseGesture,
    scrollNativeGesture,
    scrollHandler,
    resetScrollY,
  } = usePullToCloseGesture({
    enabled: visible && pullToCloseEnabled,
    screenHeight,
    animationDuration,
    translateY,
    onDismiss: handleDismiss,
  });

  // 仅在滚动宿主确实销毁后清零；重开/动画被打断时可能仍保留真实非零 offset，
  // 不能只把仲裁记录改成 0，否则下拉会把未到顶的内容误判为到顶并关闭抽屉。
  useEffect(() => {
    if (!shouldRenderContent) {
      resetScrollY();
    }
  }, [resetScrollY, shouldRenderContent]);

  // 抽屉可以嵌套（例如外层设置抽屉里的 Select 子抽屉）。遮罩点击只应关闭
  // 当前最上层抽屉，阻止事件继续冒泡到外层遮罩，避免一次点击触发多个 onClose。
  const handleOverlayTouchEnd = useCallback(
    (e: GestureResponderEvent) => {
      e.stopPropagation();
      handleDismiss();
    },
    [handleDismiss],
  );

  // 键盘/触摸 handler（阻止冒泡 / dismissKeyboardOnTouch / capture 阶段 blur）走共享 hook
  const { handleDrawerTouch, handleDrawerTouchStart, handleBodyTouchCapture } =
    useDrawerKeyboardHandlers({ dismissKeyboardOnTouch });

  useEffect(() => {
    if (!visible || !dismissKeyboardOnOpen) {
      return;
    }

    Keyboard.dismiss();
  }, [dismissKeyboardOnOpen, visible]);

  // 下拉关闭接线（供 StackScreenContainer 等自管滚动容器的子组件消费）。
  // 必须挂在 <Portal> 内部：paper Portal 把 children 交给 PortalManager 重渲染，
  // Portal 外的 Provider 不可达。value 经 useMemo 稳定，避免子树无谓重渲染。
  // 子屏消费方自建 native gesture 并 simultaneousWith 引用 pullGesture（勿复用本对象
  // 挂 detector——RNGH v3 禁止同一 gesture 挂多个 detector，Stack 多屏并存必崩 DEV guard）
  const pullWiring = useMemo(
    () => ({
      scrollHandler,
      pullGesture: pullToCloseGesture,
      enabled: pullToCloseEnabled,
      resetScroll: resetScrollY,
    }),
    [scrollHandler, pullToCloseGesture, pullToCloseEnabled, resetScrollY],
  );

  if (!shouldRenderContent) {
    return null;
  }
  // minHeight 也需要 fill 模式：让 Surface/Container 撑满，避免内容少时底部留白、footer 不贴底
  const shouldFillDrawerSurface = height != null || minHeight != null;
  // 内容区默认布局的顶部间距由是否有头部决定（有 → sizes.md、无 → 贴顶），body 内部据此派生；
  // 头部下边框同策略门控（无标题头必无边线，含空串标题）——单源见 drawerHeaderPolicy.ts
  const { headerVisible: hasHeader, headerBorder } = resolveDrawerHeaderPolicy({
    title,
    header,
    showHeaderBorder,
  });

  return (
    <DrawerShell
      viewportActive={visible && showDeferredContent}
      background={background}
      backgroundGradient={backgroundGradient}
      modal={modal}
      placement={placement}
      horizontalInset={horizontalInset}
      width={width}
      modalWidth={modalWidth}
      fill={shouldFillDrawerSurface}
      reverseContent={reverseContent}
      overlayStyle={overlayStyle}
      style={style}
      shadowStyle={shadowStyle}
      zIndex={customZIndex}
      onOverlayTouchEnd={handleOverlayTouchEnd}
      onDrawerTouch={handleDrawerTouch}
      onDrawerTouchStart={handleDrawerTouchStart}
      onBodyTouchCapture={handleBodyTouchCapture}
      pullToCloseGesture={pullToCloseGesture}
      pullWiring={pullWiring}
      animatedDrawerStyle={animatedDrawerStyle}
      animatedOverlayStyle={animatedOverlayStyle}
    >
      {/* 自动头部 / 自定义 header 插槽 */}
      <DrawerHeader
        header={header}
        headerLeft={headerLeft}
        headerTitle={headerTitle}
        title={title}
        onClose={onClose}
        showCloseButton={showCloseButton}
        headerIconColor={headerIconColor}
        showHeaderBorder={headerBorder}
        headerBorderColor={headerBorderColor}
      />
      {/* 通栏副头部：标题之下、内容之上，不随内容滚动 */}
      {subHeader ? (
        <View style={[styles.subHeader, subHeaderStyle]}>{subHeader}</View>
      ) : null}

      {/* 主要内容区域：默认 padding / containerProps 解析 / 滚动容器手势接线在 DrawerBody */}
      {/* Portal 内下发同源动画 gate；有状态内容可就地延迟，无需提升草稿或桥接 Context。 */}
      <ScreenContentReadyContext.Provider value={showDeferredContent}>
        <DrawerBody
          container={container}
          containerProps={renderedContainerProps}
          hasHeader={hasHeader}
          fill={shouldFillDrawerSurface}
          contentBottomInset={contentBottomInset}
          bodyBackgroundColor={bodyBackgroundColor}
          pullToCloseEnabled={pullToCloseEnabled}
          scrollHandler={scrollHandler}
          scrollNativeGesture={scrollNativeGesture}
        >
          {renderedBody}
          {renderedDeferred}
        </DrawerBody>
      </ScreenContentReadyContext.Provider>

      {/* footer 位经 ResolvedFooter 渲染：注入 atom 的**读取必须发生在抽屉作用域内**
          （即 Portal 内），故不能在本层直接 useAtomValue——见 ResolvedFooter 说明 */}
      <ResolvedFooter
        explicitFooter={footer}
        ready={footerReady}
        border={footerBorder}
        elevation={footerElevation}
        direction={footerDirection}
        paddingTop={footerPaddingTop}
        bottomPadding={footerBottomPadding}
        style={footerStyle}
      />
    </DrawerShell>
  );
}

/**
 * 抽屉 footer 位的解析与渲染：显式 `footer` prop 优先，其次 children 经
 * `useScreenFooter` 注入的节点（两者皆无时 `DrawerFooter` 自行不渲染）。
 *
 * ⚠️ **本组件是「读注入 atom」与「写注入 atom」同店的保证**：paper `Portal` 把 children
 * 交给 PortalManager 在 PortalHost 处重渲染，context 只沿 Portal **内部**的位置继承
 * （实测：Portal 内 Provider 可达 children，Portal 外不可达）。作用域
 * （`SCREEN_FOOTER_SCOPE_ATOMS`）由 `DrawerShell` 在 Portal 内提供，因此注入方的
 * `setFooter` 写的是**作用域 store**；读取方若在 Portal 外（如 `AppDrawerImpl` 直接
 * `useAtomValue`）读的是**默认 store**——两侧不同店，footer 必然取不到而静默消失
 * （2026-09-24 修复的实际故障：抽屉移出表格子树后 footer 按钮组不再出现）。
 * 本组件作为 DrawerShell 的 children 渲染，落在 Portal 内，故与注入方同店。
 */
function ResolvedFooter({
  explicitFooter,
  ready,
  ...footerProps
}: {
  /** 调用方显式传入的 footer（优先级高于注入）；类型沿用 AppDrawerProps['footer']，
   *  含函数形式（DrawerFooter 内部求值） */
  explicitFooter?: AppDrawerProps['footer'];
  /** 延迟区 gate：未就绪时暂不渲染 footer（双区抽屉避免 footer 先弹出） */
  ready: boolean;
} & Omit<DrawerFooterProps, 'footer'>) {
  const injectedFooter = useAtomValue(screenFooterAtom);
  return (
    <DrawerFooter
      footer={ready ? (explicitFooter ?? injectedFooter) : null}
      {...footerProps}
    />
  );
}

const styles = StyleSheet.create({
  subHeader: {
    backgroundColor: colors.white.a100,
    paddingHorizontal: sizes.md,
  },
});
