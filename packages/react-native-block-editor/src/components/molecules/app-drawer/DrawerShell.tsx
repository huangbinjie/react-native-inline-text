/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description AppDrawer 的外壳渲染层（自 AppDrawer.tsx 拆出，行为不变）：遮罩 → 抽屉壳 →
 *              抽屉表面 → 下拉手势与内容容器 → Done 键盘附件，外加 Portal 与下拉关闭接线 Provider。
 *
 *              结构契约（勿改）：
 *              - 内容经 `<Portal>` teleport（Form context 约束与 PullToCloseContext 可达性都依赖它，
 *                见 app-drawer/AGENTS.md「Form + Portal context」）
 *              - Provider 必须挂在 Portal **内部**：paper Portal 把 children 交给 PortalManager 重渲染，
 *                Portal 之外的 Provider 不可达（StackScreenContainer 的滚动仲裁接线依赖它）。
 *                **footer 注入作用域（SCREEN_FOOTER_SCOPE_ATOMS）同理必须在此**——它正是被
 *                抽屉 children 写入、被 footer 位读取的那对 atom；挂在 Portal 外时 children 的
 *                `useScreenFooter().setFooter()` 会落到未隔离的默认 store，抽屉 footer 位读不到
 *                → 按钮组静默不渲染（2026-09-24 修复；`FullScreenDrawer` 把 `ScreenFrame`
 *                放在自己的 Portal 内、天然正确，可作对照）
 *              - 下拉关闭手势包住整个抽屉内容（header/body/footer/背景皆可下拉）；detector 为
 *                display:contents，不改变布局
 *              - `DoneKeyboardAccessory` 放在 drawerSurface 的**同层**（drawerShell 内）：surface
 *                有 overflow:hidden 会裁剪动画偏移
 *              - GestureDetector 由调用方按「是否有自定义滚动容器」在 body 内部恒渲染，本层只挂
 *                下拉 pan（不随 pullToCloseEnabled 条件切换包裹层，避免 BodyContainer 重挂载）
 *              - `OverlaySurfaceContext`（2026-10-26）同在 Portal 内下发：drawerSurface 的测量
 *                句柄供抽屉内的浮层组件（DropdownMenu / AppTooltip 等）量表面窗口矩形，
 *                浮层跟随抽屉宿主定位、左右钳制在抽屉边界内（中/大屏窗口模式抽屉的左右
 *                边距即弹层边界；Context 见 atoms/OverlaySurfaceContext.tsx 头注释）
 */
import { ScopeProvider } from 'jotai-scope';
import { type ReactNode, useMemo, useRef } from 'react';
import {
  type GestureResponderEvent,
  type StyleProp,
  StyleSheet,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import {
  GestureDetector,
  type usePanGesture,
} from 'react-native-gesture-handler';
import { Portal } from 'react-native-paper';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { OverlaySurfaceContext } from "../../atoms/OverlaySurfaceContext";
import { Container } from "../../atoms/layout/index";
import { DoneKeyboardAccessory } from "../keyboard-accessories/DoneKeyboardAccessory";
import { VisibilityViewport } from "../viewport/VisibilityViewport";
import { SCREEN_FOOTER_SCOPE_ATOMS } from "../../templates/screenFooterAtoms";
import { absoluteFull, colors, zIndex } from "../../../themes/appTheme";

import { DrawerBackground } from './DrawerBackground';
import {
  PullToCloseContext,
  type PullToCloseWiring,
} from './PullToCloseContext';
import type { DrawerGradientProps } from './types';

export interface DrawerShellProps {
  /** Hidden/entering retained drawers must not report visible descendants. */
  viewportActive?: boolean;
  /** 容器内部内容（header / subHeader / body / footer 由调用方按序组装） */
  children?: ReactNode;
  /** 抽屉统一背景渐变（背景层最底层） */
  backgroundGradient?: DrawerGradientProps;
  /** 自定义背景节点（背景层最上层） */
  background?: ReactNode;
  /** 是否 modal 弹窗模式（居中 + 缩放） */
  modal: boolean;
  /** 弹出位置（top 圆角在下、bottom 圆角在上） */
  placement: 'bottom' | 'top';
  /** 非 modal 浮层左右内缩（仅 iPad 非 0；0 时不写 left/right） */
  horizontalInset: number;
  /** 显式固定宽度（覆盖 modal 默认宽度），仅 modal 模式生效 */
  width?: number;
  /** modal 默认宽度（屏幕宽减去两侧 inset） */
  modalWidth?: number;
  /** fill 模式（height / minHeight 固定）：Surface 与容器 flex:1 撑满 */
  fill: boolean;
  /** 内容旋转 180 度（面向客户的反向展示） */
  reverseContent?: boolean;
  /** 自定义遮罩层样式 */
  overlayStyle?: StyleProp<ViewStyle>;
  /** 自定义抽屉表面样式 */
  style?: StyleProp<ViewStyle>;
  /** 自定义抽屉阴影样式 */
  shadowStyle?: StyleProp<ViewStyle>;
  /** 自定义 z-index 层级（未传时不写，走 styles.overlay 的默认层） */
  zIndex?: number;
  /** 遮罩触摸结束（阻止冒泡；是否关闭由 AppDrawer 按 modal / dismissable 门控） */
  onOverlayTouchEnd: (e: GestureResponderEvent) => void;
  /** 抽屉壳触摸结束（阻止冒泡到外层遮罩，抽屉嵌套时不误关外层） */
  onDrawerTouch: (e: { stopPropagation: () => void }) => void;
  /** 抽屉表面触摸开始（dismissKeyboardOnTouch 时收起键盘） */
  onDrawerTouchStart: (e: GestureResponderEvent) => void;
  /** 捕获阶段 blur 当前输入框（恒返回 false，不接管 responder） */
  onBodyTouchCapture: (e: GestureResponderEvent) => boolean;
  /** 下拉关闭 pan 手势（包住整个抽屉内容） */
  pullToCloseGesture: ReturnType<typeof usePanGesture>;
  /** 下拉关闭接线（经 Portal 内的 Provider 下发给子屏滚动容器） */
  pullWiring: PullToCloseWiring;
  /** 抽屉开关动画样式（位移 / modal 缩放 + 淡入淡出） */
  animatedDrawerStyle: AnimatedStyle<ViewStyle>;
  /** 遮罩淡入淡出动画样式 */
  animatedOverlayStyle: AnimatedStyle<ViewStyle>;
}

/**
 * 抽屉定位样式：modal 模式用各自的 modal 表面样式（壳/表面不同），
 * 否则按 placement 取 top/bottom 圆角样式。抽出以消除两处调用点的嵌套三元。
 */
function resolvePlacementStyle(
  modal: boolean,
  modalStyle: ViewStyle,
  placement: 'bottom' | 'top',
): ViewStyle {
  if (modal) {
    return modalStyle;
  }
  return placement === 'top' ? styles.drawerTop : styles.drawerBottom;
}

export function DrawerShell({
  viewportActive = true,
  children,
  backgroundGradient,
  background,
  modal,
  placement,
  horizontalInset,
  width,
  modalWidth,
  fill: shouldFillDrawerSurface,
  reverseContent,
  overlayStyle,
  style,
  shadowStyle,
  zIndex: customZIndex,
  onOverlayTouchEnd,
  onDrawerTouch,
  onDrawerTouchStart,
  onBodyTouchCapture,
  pullToCloseGesture,
  pullWiring,
  animatedDrawerStyle,
  animatedOverlayStyle,
}: DrawerShellProps) {
  // 抽屉表面测量句柄：经 Portal 内 Provider 下发给抽屉内的浮层组件（DropdownMenu 等），
  // 展开时 measureInWindow 量表面窗口矩形，浮层跟随抽屉宿主定位（OverlaySurfaceContext）。
  // react-hooks/refs 规则要求 ref 由 useRef 就地声明（渲染期传递需显式来源）
  const surfaceRef = useRef<ViewInstance | null>(null);
  const surfaceContextValue = useMemo(() => ({ surfaceRef }), [surfaceRef]);

  return (
    <Portal>
      <ScopeProvider atoms={SCREEN_FOOTER_SCOPE_ATOMS}>
        <PullToCloseContext.Provider value={pullWiring}>
          <OverlaySurfaceContext.Provider value={surfaceContextValue}>
            <Animated.View
              testID="drawer-overlay"
              style={[
                styles.overlay,
                overlayStyle,
                animatedOverlayStyle,
                customZIndex !== undefined && { zIndex: customZIndex },
              ]}
              onTouchEnd={onOverlayTouchEnd}
            >
              <Animated.View
                style={[
                  styles.drawerShell,
                  resolvePlacementStyle(modal, styles.drawerModal, placement),
                  animatedDrawerStyle,
                  shadowStyle,
                  // iPad 浮层左右内缩（非 modal 模式）
                  horizontalInset > 0 &&
                    !modal && {
                      left: horizontalInset,
                      right: horizontalInset,
                    },
                  // 模态对话框模式：固定宽度，居中显示
                  modal && {
                    width: width ?? modalWidth,
                  },
                ]}
                onTouchEnd={onDrawerTouch}
              >
                <VisibilityViewport
                  viewRef={surfaceRef}
                  active={viewportActive}
                  // 测量 ref 需要 native 节点真实存在（collapsable 视图会被优化合并，measure 失效）
                  collapsable={false}
                  style={[
                    styles.drawerSurface,
                    shouldFillDrawerSurface
                      ? styles.drawerSurfaceFill
                      : styles.drawerSurfaceAutoHeight,
                    resolvePlacementStyle(
                      modal,
                      styles.drawerModalSurface,
                      placement,
                    ),
                    style,
                  ]}
                  onTouchStart={onDrawerTouchStart}
                  onStartShouldSetResponderCapture={onBodyTouchCapture}
                >
                  {/* 下拉关闭手势包住整个抽屉内容（header/body/footer/背景皆可下拉）；
                  detector 为 display:contents，不改变布局 */}
                  {() => (
                    <GestureDetector gesture={pullToCloseGesture}>
                      <Container
                        style={[
                          shouldFillDrawerSurface
                            ? styles.containerFill
                            : styles.containerAutoHeight,
                          reverseContent && styles.reversedContainer,
                        ]}
                      >
                        <DrawerBackground
                          backgroundGradient={backgroundGradient}
                          background={background}
                        />
                        {children}
                      </Container>
                    </GestureDetector>
                  )}
                </VisibilityViewport>
                {/* drawerSurface 有 overflow:hidden 会裁剪动画偏移，放在同层 drawerShell 内 */}
                <DoneKeyboardAccessory />
              </Animated.View>
            </Animated.View>
          </OverlaySurfaceContext.Provider>
        </PullToCloseContext.Provider>
      </ScopeProvider>
    </Portal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...absoluteFull,
    backgroundColor: colors.shades.a50,
    zIndex: zIndex.drawer,
    elevation: 5,
  },
  drawerShell: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  drawerSurface: {
    overflow: 'hidden',
    elevation: 16,
    backgroundColor: colors.white.a100,
  },
  drawerSurfaceFill: {
    flex: 1,
  },
  drawerSurfaceAutoHeight: {
    flexShrink: 1,
    maxHeight: '100%',
  },
  drawerBottom: {
    bottom: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  drawerTop: {
    top: 0,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  drawerModal: {
    top: '50%',
    left: '50%',
    borderRadius: 20,
    overflow: 'visible',
  },
  drawerModalSurface: {
    borderRadius: 20,
  },
  containerFill: {
    flex: 1,
  },
  containerAutoHeight: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 0,
    maxHeight: '100%',
  },
  reversedContainer: {
    transform: [{ rotate: '180deg' }],
  },
});
