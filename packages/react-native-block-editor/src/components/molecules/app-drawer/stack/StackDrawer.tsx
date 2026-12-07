/**
 * StackDrawer - 嵌套 Stack Navigator 的底部抽屉（AppDrawer 扩展）
 *
 * 创建日期：2026-07-21
 * 描述：在 AppDrawer 之上封装 NavigationIndependentTree + NavigationContainer + 路由跟踪，
 *      自动派生：返回按钮（canGoBack 时注入 AppDrawer headerLeft）、动态 title / footer（基于当前路由）。
 *      调用方在 children 内写自己的 <Stack.Navigator>（含 Screen），保留 ParamList 类型与 Screen 闭包传 props。
 *
 * 取代过去 6 处 stack drawer 手写的 NavigationIndependentTree/NavigationContainer/onStateChange 样板，
 * 也取代 AppDrawer 原有的 childNavigation 注册机制（AppDrawerContext/useRegisterDrawerNavigation/useDrawerTitle）：
 * StackDrawer 通过 navigationRef + onStateChange 自管路由状态，子屏幕无需注册 / 上报标题。
 *
 * 返回按钮归 StackDrawer 独有（AppDrawer 仅提供 headerLeft 槽位）：
 * 栈深度 > 0 时渲染返回按钮（onPress = navigationRef.goBack），根屏不渲染。
 * 重开契约（方案 B，用户确认）：每次打开恒回根屏，不恢复子页面。渲染期 visible 边沿
 * 先置 activeRoute → null（header/footer 立即按根屏渲染，次级页状态不残留）；
 * destroyOnClose 卸载旧栈 → 新容器从 initialRouteName 挂载、天然回根；容器常驻
 * （destroyOnClose=false，onReady 不会再触发）→ visible 边沿 effect 主动 popToTop
 * 把存活栈弹回根屏。
 *
 * 泛型 ParamList 透传给 navigationRef，调用方保留 navigate/reset 的 ParamList 类型安全。
 *
 * @example
 * ```tsx
 * type ParamList = { List: undefined; Edit: { id: string } };
 * const Stack = createDrawerStackNavigator<ParamList>();
 * <StackDrawer<ParamList>
 *   visible={visible}
 *   onClose={onClose}
 *   title={route => route?.name === 'Edit' ? 'Edit' : 'List'}
 *   footer={route => route?.canGoBack ? <SaveButton/> : <DoneButton/>}
 * >
 *   <Stack.Navigator initialRouteName="List" screenOptions={{ headerShown: false }}>
 *     <Stack.Screen name="List" component={ListScreen} />
 *     <Stack.Screen name="Edit" component={EditScreen} />
 *   </Stack.Navigator>
 * </StackDrawer>
 * ```
 */
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type StyleProp, type ViewStyle } from 'react-native';

import {
  NavigationContainer,
  type NavigationContainerRef,
  NavigationIndependentTree,
} from '@react-navigation/native';

import { AppHeaderBackButton } from "../../AppHeaderBackButton";

import { AppDrawer, type AppDrawerProps } from '../AppDrawer';
import { resolveDrawerHeaderPolicy } from '../drawerHeaderPolicy';
import { StackDrawerHeaderProvider } from './StackDrawerContext';
import {
  type ActiveRoute,
  resolveRouteProp,
  useStackRouteTracking,
} from './useStackRouteTracking';

// ActiveRoute 公共 API 保持从本文件可导入（历史路径；单源在 useStackRouteTracking）
export type { ActiveRoute } from './useStackRouteTracking';

/**
 * StackDrawer body 默认三向 padding 清零。
 * 子抽屉各自管理滚动内容与边距，AppDrawer 的 contentPaddingStyle（paddingHorizontal/paddingTop/paddingBottom）
 * 不应干预。用具体属性（非 padding/paddingVertical 简写）确保覆盖 contentPaddingStyle ——
 * RN flatten 中简写属性无法覆盖同名具体属性。
 */
const BODY_NO_PADDING: ViewStyle = {
  paddingHorizontal: 0,
  paddingTop: 0,
  paddingBottom: 0,
};

/**
 * ⚠️ 刻意 Omit 掉 `deferredContent`：StackDrawer 的 body 是 react-navigation 的
 * `<NavigationContainer>`（根视图 flex:1），会占满 AppDrawer 的 fill body——延迟区作为
 * 它的兄弟节点只能拿到 0 高度，**渲染出来但不可见**（类型合法、运行期静默失效）。
 * 子屏内容要延迟挂载请在子屏自己的滚动容器里做（或给 StackScreenContainer 加延迟槽），
 * 不要指望这里透传。
 */
export interface StackDrawerProps<
  ParamList extends Record<string, object | undefined>,
> extends Omit<
  AppDrawerProps,
  | 'children'
  | 'title'
  | 'footer'
  | 'subHeader'
  | 'deferredContent'
  | 'headerLeft'
> {
  /** <Stack.Navigator>...</Stack.Navigator>，由调用方创建以保留 ParamList 类型与 Screen 闭包 */
  children: React.ReactNode;
  /** 透传 NavigationContainer ref（命令式 reset/navigate）；不传则内部自建 */
  navigationRef?: React.RefObject<NavigationContainerRef<ParamList> | null>;
  /** 路由变化回调（调用方做命令式副作用，如关闭重置 stack 到根屏） */
  onActiveRouteChange?: (route: ActiveRoute) => void;
  /** 标题：字符串或基于当前路由的函数（首次渲染前 route 为 null；返回 undefined 表示不显示标题） */
  title?: string | ((route: ActiveRoute | null) => string | undefined);
  /** 关闭按钮只在根路由显示；默认沿用 AppDrawer 的关闭按钮策略。 */
  closeButtonOnRootOnly?: boolean;
  /** 禁用内置返回按钮，例如地址正在保存时。 */
  backDisabled?: boolean;
  /** 返回前执行清理或同步检查；返回 false 阻止本次 pop。 */
  onBeforeBack?: () => boolean | void;
  /** footer：ReactNode 或基于当前路由的函数（首次渲染前 route 为 null） */
  footer?: React.ReactNode | ((route: ActiveRoute | null) => React.ReactNode);
  /** 通栏副头部：ReactNode 或基于当前路由的函数（首次渲染前 route 为 null；返回 null/false 不渲染） */
  subHeader?:
    | React.ReactNode
    | ((route: ActiveRoute | null) => React.ReactNode);
}

export function StackDrawer<
  ParamList extends Record<string, object | undefined>,
>(props: StackDrawerProps<ParamList>) {
  const {
    children,
    navigationRef: navigationRefProp,
    onActiveRouteChange,
    title,
    footer,
    subHeader,
    visible,
    headerIconColor,
    showCloseButton = true,
    closeButtonOnRootOnly,
    backDisabled,
    onBeforeBack,
    containerProps: callerContainerProps,
    ...restAppDrawerProps
  } = props;

  const { t } = useTranslation();
  const internalNavRef = useRef<NavigationContainerRef<ParamList> | null>(null);
  // 调用方传 ref 时优先使用（命令式 reset/navigate 可达），否则用内部 ref 供电返回按钮 goBack
  const navRef = navigationRefProp ?? internalNavRef;

  // 路由跟踪 + 重开契约（方案 B）：单源在 useStackRouteTracking（FullScreenStackDrawer 同源）
  const { activeRoute, handleStateChange, handleReady, handleBack } =
    useStackRouteTracking({
      visible,
      navRef,
      onActiveRouteChange,
    });

  // body 三向 padding 默认清零（子抽屉自管），调用方 containerProps.style 在数组后者优先可覆盖
  // containerProps 类型为 Record<string, unknown>；style 实为 AppDrawer body 的 StyleProp<ViewStyle>
  const callerStyle = callerContainerProps?.style as
    | StyleProp<ViewStyle>
    | undefined;
  const containerProps = {
    ...callerContainerProps,
    style: [BODY_NO_PADDING, callerStyle],
  };

  const resolvedTitle = resolveRouteProp(title, activeRoute);
  const resolvedFooter = resolveRouteProp(footer, activeRoute);
  const resolvedSubHeader = resolveRouteProp(subHeader, activeRoute);
  // 标题可见性（下发给子屏容器派生顶部间距）：策略单源（../drawerHeaderPolicy.ts），
  // 与 AppDrawer/FullScreenDrawer/FullScreenStackDrawer 同口径（非空标题或自定义
  // header 即有标题头，空串视同无）。逐帧由 resolvedTitle 计算，header 有无与内容
  // 顶距永远同帧一致，路由切换（标题显隐）时顶距随之增减。
  const { headerVisible } = resolveDrawerHeaderPolicy({
    title: resolvedTitle,
    header: (restAppDrawerProps as { header?: React.ReactNode }).header,
  });
  // 栈深度 > 0 时向 AppDrawer headerLeft 注入返回按钮；根屏 headerLeft 为 undefined（AppDrawer 占位）
  const headerLeft = activeRoute?.canGoBack ? (
    <AppHeaderBackButton
      accessibilityLabel={t('Back')}
      testID="stack-drawer-back-btn"
      disabled={backDisabled}
      iconColor={headerIconColor}
      onPress={() => {
        if (!visible || backDisabled || onBeforeBack?.() === false) return;
        handleBack();
      }}
    />
  ) : undefined;

  return (
    <AppDrawer
      {...restAppDrawerProps}
      containerProps={containerProps}
      visible={visible}
      headerIconColor={headerIconColor}
      title={resolvedTitle}
      footer={resolvedFooter}
      subHeader={resolvedSubHeader}
      headerLeft={headerLeft}
      showCloseButton={
        showCloseButton && !(closeButtonOnRootOnly && activeRoute?.canGoBack)
      }
    >
      <StackDrawerHeaderProvider value={headerVisible}>
        <NavigationIndependentTree>
          <NavigationContainer
            ref={navRef}
            onStateChange={handleStateChange}
            onReady={handleReady}
          >
            {children}
          </NavigationContainer>
        </NavigationIndependentTree>
      </StackDrawerHeaderProvider>
    </AppDrawer>
  );
}
