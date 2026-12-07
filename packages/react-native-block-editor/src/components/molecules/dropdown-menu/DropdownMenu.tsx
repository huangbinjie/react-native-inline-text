/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 下拉菜单：trigger 点击后在 Portal 里弹出浮层面板（或用底部抽屉承载选项），
 *              含 iPad 断点宽度、键盘避让、进入时刻朝向锁定与进出场动画。
 *              本文件只保留组件主体与组装。
 *
 *              ## 文件组织
 *              本目录按职责拆分（原单文件 879 行）：
 *              - `types.ts` — 公开类型（四种菜单项 / 菜单项联合 / Props）与内部 TriggerRect
 *              - `constants.ts` — 浮层与 item 的模块级布局常量
 *              - `itemModel.ts` — 菜单项判定纯函数（hasAnyIcon / isActionItem / findSelectedItemIndex）与列表 key
 *              - `positioning.ts` — 朝向计算（computeShowAbove）与浮层 style 解算
 *              - `iconColor.tsx` — danger 项图标着色（withDangerIconColor）
 *              - `MenuItem.tsx` — 菜单项视觉块（item / header / footer / divider，两种模式共用）
 *              - `DropdownPanel.tsx` — 浮层下拉面板（背板 + 动画容器 + 滚动区）
 *              - `DropdownDrawer.tsx` — 抽屉宿主（默认虚拟列表 / 显式 height=null 的内容撑高菜单）
 *              - `VirtualizedMenuList.tsx` — opt-in AppFlatList 宿主 / 短内容收缩 / 远端 selected 恢复
 *              - `useMenuItemPress.ts` — 菜单项按压 + 接口等待 loading（含 loading 键匹配契约，见该文件头）
 *              - `useDropdownPanelWidth.ts` — 自动宽度浮层宽度解算（测量层实测 + clamp 下发）
 *              - `useDropdownMenuGeometry.ts` — 浮层可用空间、高度与定位几何
 *              - `styles.ts` — 样式表
 *
 *              ## 浮层高度上限（2026-10-26 iPad 整改 → 2026-10-27 iPhone → 同日固定 max）
 *              浮层最大高度 = **min(固定上限 DROPDOWN_MAX_HEIGHT, 触发侧可用空间)**
 *              （宿主内可用空间按宿主边界解算，见下节）：菜单内容超过上限级别才滚动
 *              （DROPDOWN_MAX_HEIGHT = 560，取值依据见 constants 注释）；可用空间小于
 *              上限时以空间为准——仅物理放不下才滚动。演进史：原按设备钳半屏
 *              （PHONE/TABLET_DROPDOWN_MAX_HEIGHT_RATIO），Post Tools 全量菜单（12 项 +
 *              分割线 ≈ 533pt）任何机型半屏都装不下 → 滚动条（2026-10-26 iPad、
 *              2026-10-27 iPhone 两轮用户反馈），删除设备分支改为「可用空间全量展开」；
 *              同日再按用户口径「设置一个合适的 max，达到一定级别的长度才显示滚动条」
 *              收敛为固定 max + 可用空间取 min（长菜单不无限撑满屏幕）。
 *
 *              ## 浮层跟随宿主（2026-10-26，浮层不溢出宿主容器，组件内默认特性）
 *              trigger 在浮层宿主（AppDrawer 等抽屉 / AppModal·ConfirmModal 等弹窗）
 *              内时（OverlaySurfaceContext 可达，见 atoms/OverlaySurfaceContext.tsx），
 *              展开时额外 measureInWindow 量宿主表面窗口矩形（hostRect），把定位基准
 *              （positioning.computeDropdownPosition 的 containerRect 路径）——浮层
 *              跟随宿主定位、不再溢出到抽屉外（用户反馈「抽屉中的下拉弹窗尽量不要
 *              溢出到弹窗外部」；左右不溢出是硬要求，垂直空间不够在宿主内滚动）。
 *              不在抽屉内时 hostRect 为 null，整窗定位行为不变。
 *
 *              接口类菜单项的 loading 等待契约（对齐 web，2026-10-26）随按压处理
 *              拆至 `useMenuItemPress.ts`，契约全文见该文件头。
 */
import { useBoolean, useMemoizedFn } from 'ahooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  Platform,
  type ScrollViewInstance,
  View,
  type ViewInstance,
  useWindowDimensions,
} from 'react-native';

import { useOverlaySurfaceRef } from "../../atoms/OverlaySurfaceContext";
import { AppPressable } from "../../atoms/ui/AppPressable";
import { usePopupAnimation } from "../../../hooks/usePopupAnimation";

import { DropdownDrawer } from './DropdownDrawer';
import { DropdownPanel } from './DropdownPanel';
import { DROPDOWN_GAP, VERTICAL_MARGIN } from './constants';
import { findSelectedItemIndex, hasAnyIcon } from './itemModel';
import { computeShowAbove } from './positioning';
import { dropdownMenuStyles as styles } from './styles';
import type { DropdownMenuProps, TriggerRect } from './types';
import { useDropdownMenuGeometry } from './useDropdownMenuGeometry';
import { useDropdownPanelWidth } from './useDropdownPanelWidth';
import { useMenuItemPress } from './useMenuItemPress';
import { useStickyVisualY } from './useStickyVisualY';

export type {
  DropdownMenuActionItem,
  DropdownMenuItem,
  DropdownMenuItemDivider,
  DropdownMenuItemFooter,
  DropdownMenuItemHeader,
  DropdownMenuProps,
} from './types';

export function DropdownMenu({
  trigger,
  items,
  onItemPress,
  contentStyle,
  scrollContentStyle,
  panelBackground,
  containerStyle,
  fullWidth,
  maxWidth,
  visible: controlledVisible,
  onVisibleChange,
  disableTriggerPress = false,
  hideBackdrop,
  matchTriggerWidth = false,
  horizontalContentMinWidth,
  horizontalAlignment,
  placement = 'auto',
  stickyScrollOffsetRef,
  slideDistance,
  presentation = 'menu',
  virtualized = false,
  drawerTitle,
  drawerHeight,
  drawerSearch,
  drawerPremeasureKey,
  drawerPullToClose,
  fixedItemHeight,
  respectKeyboard = true,
  dismissKeyboardFirst = false,
  onDismissKeyboardFirst,
  header,
  pinnedHeader,
  footer,
  emptyComponent,
  itemNumberOfLines = 1,
  testID,
}: DropdownMenuProps) {
  const isDrawerPresentation = presentation === 'drawer';
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const triggerRef = useRef<ViewInstance>(null);
  // 浮层宿主表面测量句柄（OverlaySurfaceContext，宿主在各自 Portal 内下发）：
  // 宿主内展开时量宿主窗口矩形，浮层跟随宿主定位；不在宿主内为 null
  const overlaySurfaceRef = useOverlaySurfaceRef();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { resolve: resolveStickyVisualY, onLayout: onTriggerLayout } =
    useStickyVisualY();
  /** 本次展开是否已完成「定位选中项」：关闭时复位，下次展开重新定位一次 */
  const didAutoScrollRef = useRef(false);
  /** 上一次 effect 观察到的 visible：受控开启的 false→true 边沿只重测一次（防 setRect 循环） */
  const wasVisibleRef = useRef(false);
  const [
    uncontrolledVisible,
    {
      setTrue: setUncontrolledVisibleTrue,
      setFalse: setUncontrolledVisibleFalse,
    },
  ] = useBoolean(false);
  const [rect, setRect] = useState<TriggerRect | null>(null);
  /**
   * 定位宿主容器窗口矩形（宿主内 = 宿主表面，OverlaySurfaceContext 量得；不在宿主内为
   * null → 整窗定位，行为不变）。展开（measureTrigger）与键盘帧变化重测时同步刷新。
   */
  const [hostRect, setHostRect] = useState<TriggerRect | null>(null);
  // 宿主容器上下边界（窗口坐标）：缺省 = 整窗
  const isControlled = controlledVisible !== undefined;
  const visible = controlledVisible ?? uncontrolledVisible;
  const showIconSlot = useMemo(() => hasAnyIcon(items ?? []), [items]);

  // 初始尚未测量 trigger，computeShowAbove 对 null rect 的结果为 false；测量时再锁定真实朝向。
  const [lockedShowAbove, setLockedShowAbove] = useState(false);
  const { dropdownMaxHeight, dropdownPosition, isAutoWidthPanel } =
    useDropdownMenuGeometry({
      contentStyle,
      fullWidth,
      horizontalAlignment,
      lockedShowAbove,
      matchTriggerWidth,
      maxWidth,
      placement,
      rect,
      hostRect,
      screenHeight,
      screenWidth,
      respectKeyboard,
    });

  // 锁定 enter 时刻的 showAbove。measureTrigger 在 animate=true 路径（菜单打开）
  // 里同步 setLockedShowAbove，把 measure 出的真实 rect 算出的朝向锁住。
  // renderVisible=true 期间不会再调 measureTrigger（只 close 时 animateOut），
  // 所以 lock 保持在 enter 时刻，exit 动画 placement 稳定 → 不再「先跳到下方再消失」。

  const { renderVisible, contentReady, animatedStyle, animateIn, animateOut } =
    usePopupAnimation({ showAbove: lockedShowAbove, slideDistance });

  // 展开时要滚动定位的目标行（显式 selected 优先，回退「首个带 icon 的 action 项」；无则 -1）
  const selectedItemIndex = useMemo(
    () => findSelectedItemIndex(items),
    [items],
  );

  // 关闭（浮层卸载）后复位标记，保证下次展开重新定位。
  useEffect(() => {
    if (!renderVisible) {
      didAutoScrollRef.current = false;
    }
  }, [renderVisible]);

  /**
   * 行布局回填（menu 模式，MenuItem onLayout 上报行 y）：展开时首个回填的「选中行」即
   * 立即定位，不再猜布局时机。
   *
   * 历史故障：原实现用展开帧内的 requestAnimationFrame 读「行号 → y」缓存，但行 onLayout
   * 到达时刻不保证落在那一帧内（打开 effect 里的 clear() 还可能抹掉已到达的行位置），于是
   * 偶发读到 y == null 而静默不定位。改为「行自己上报、到了就定位」后与帧序无关，稳定。
   */
  const handleItemLayout = useMemoizedFn((index: number, y: number) => {
    if (didAutoScrollRef.current || index !== selectedItemIndex) {
      return;
    }

    didAutoScrollRef.current = true;
    scrollRef.current?.scrollTo({ y, animated: false });
  });

  /**
   * 用测得的 trigger 矩形与宿主容器矩形落地定位：setRect（animate 路径同步锁定 enter
   * 朝向并起进场动画）。setRect/setLockedShowAbove 在同一回调里 batch，enter 动画第一帧
   * 的 placement 即为 enter 时刻真实朝向，无闪烁；renderVisible=true 期间不再调
   * measureTrigger（键盘变化时例外），退出动画期间保持最后一次定位的朝向
   * → 不再「先跳到下方再消失」。
   *
   * 宿主容器（host，抽屉表面矩形）参与上下空间解算：containerBottom 取宿主下缘（整窗
   * 时 = 屏高）、上方空间扣除宿主上缘——浮层可用空间始终在宿主边界内解算。
   */
  const applyTriggerRect = useMemoizedFn(
    (
      x: number,
      rawY: number,
      width: number,
      height: number,
      host: TriggerRect | null,
      animate: boolean,
      onMeasured?: () => void,
    ) => {
      // sticky 视觉 y 首次校正后锁定，滚动 / 选中回顶都不漂（详见 AGENTS.md ②）
      const measuredY = resolveStickyVisualY(
        rawY,
        stickyScrollOffsetRef,
        screenHeight,
      );
      // 宿主容器上下边界（窗口坐标）：不在抽屉内 = 整窗
      const containerTop = host?.y ?? 0;
      const containerBottom = host ? host.y + host.height : screenHeight;
      let nextShowAbove = lockedShowAbove;

      if (animate || visible) {
        const keyboardVisible = Keyboard.isVisible();
        const effectiveBottom =
          respectKeyboard && keyboardVisible
            ? Math.min(
                containerBottom,
                Keyboard.metrics()?.screenY ?? screenHeight,
              )
            : containerBottom;
        const spaceAbove = Math.max(
          0,
          measuredY - DROPDOWN_GAP - VERTICAL_MARGIN - containerTop,
        );
        const spaceBelow = Math.max(
          0,
          effectiveBottom -
            (measuredY + height + DROPDOWN_GAP) -
            VERTICAL_MARGIN,
        );
        nextShowAbove = computeShowAbove(
          { x, y: measuredY, width, height },
          placement,
          spaceAbove,
          spaceBelow,
        );
        setLockedShowAbove(nextShowAbove);
      }

      setRect({ x, y: measuredY, width, height });
      if (animate) {
        animateIn();
      }

      onMeasured?.();
    },
  );

  const measureTrigger = useMemoizedFn(
    ({
      animate = false,
      onMeasured,
    }: { animate?: boolean; onMeasured?: () => void } = {}) => {
      triggerRef.current?.measureInWindow(
        (x: number, y: number, width: number, height: number) => {
          // 宿主内（OverlaySurfaceContext 可达）：同一帧顺带量宿主表面窗口矩形，
          // 定位基准跟随宿主；表面节点拿不到（未挂载）时按整窗定位，行为不变
          const surface = overlaySurfaceRef?.current;

          if (surface?.measureInWindow) {
            surface.measureInWindow(
              (hostX: number, hostY: number, hostW: number, hostH: number) => {
                const host = {
                  x: hostX,
                  y: hostY,
                  width: hostW,
                  height: hostH,
                };
                setHostRect(host);
                applyTriggerRect(
                  x,
                  y,
                  width,
                  height,
                  host,
                  animate,
                  onMeasured,
                );
              },
            );
            return;
          }

          setHostRect(null);
          applyTriggerRect(x, y, width, height, null, animate, onMeasured);
        },
      );
    },
  );

  useEffect(() => {
    if (isDrawerPresentation) {
      return;
    }

    if (visible) {
      // 受控开启（DropdownContainer 族不经 handlePress）在 false→true 边沿重测
      // trigger（2026-11-06 用户反馈「弹层应跟随宿主定位，不能跟着滚动一起跑」）：
      // 复用的旧 rect 是上一次展开的窗口坐标——期间页面滚动过就会把弹层留在滚动前
      // 的位置。非受控开启 handlePress 已同帧测过（fresh rect）走 fast path；
      // 同一次开启内的 effect 重跑只 animateIn、不重复 setRect（防 update depth 循环）。
      if ((isControlled && !wasVisibleRef.current) || !rect) {
        measureTrigger({ animate: true });
      } else {
        animateIn();
      }
      wasVisibleRef.current = true;
      return;
    }

    if (renderVisible) {
      animateOut();
    }
    wasVisibleRef.current = false;
  }, [
    animateIn,
    animateOut,
    isControlled,
    isDrawerPresentation,
    measureTrigger,
    rect,
    renderVisible,
    screenHeight,
    visible,
  ]);

  useEffect(() => {
    if (isDrawerPresentation || !visible || !respectKeyboard) {
      return;
    }

    const handleKeyboardFrameChange = (_event: KeyboardEvent) => {
      requestAnimationFrame(() => measureTrigger());
    };

    const handleKeyboardHide = () => {
      requestAnimationFrame(() => measureTrigger());
    };

    const subscriptions =
      Platform.OS === 'ios'
        ? [
            Keyboard.addListener(
              'keyboardWillChangeFrame',
              handleKeyboardFrameChange,
            ),
            // The form's keyboard scroll and RN keyboard metrics settle at didShow/didHide.
            Keyboard.addListener('keyboardDidShow', handleKeyboardFrameChange),
            Keyboard.addListener('keyboardDidHide', handleKeyboardHide),
          ]
        : [
            Keyboard.addListener('keyboardDidShow', handleKeyboardFrameChange),
            Keyboard.addListener('keyboardDidHide', handleKeyboardHide),
          ];

    return () => {
      subscriptions.forEach(subscription => subscription.remove());
    };
  }, [isDrawerPresentation, measureTrigger, respectKeyboard, visible]);

  const shouldDismissKeyboardFirst = useMemoizedFn(() => {
    return dismissKeyboardFirst && visible && Keyboard.isVisible();
  });

  const dismissKeyboardIfNeeded = useMemoizedFn(() => {
    if (!shouldDismissKeyboardFirst()) {
      return false;
    }

    onDismissKeyboardFirst?.();
    Keyboard.dismiss();
    return true;
  });

  const closeMenu = useMemoizedFn(() => {
    if (isControlled) {
      onVisibleChange?.(false);
    } else {
      setUncontrolledVisibleFalse();
    }
  });

  const handlePress = useMemoizedFn(() => {
    if (visible) {
      if (dismissKeyboardIfNeeded()) {
        return;
      }

      closeMenu();
      return;
    }

    const openMenu = () => {
      if (isControlled) {
        onVisibleChange?.(true);
      } else {
        setUncontrolledVisibleTrue();
      }
    };
    if (isDrawerPresentation) {
      openMenu();
      return;
    }

    // 点击时立即测量宿主真实位置（此时视图层级最稳定，Portal 尚未渲染）
    measureTrigger({ animate: true, onMeasured: openMenu });
  });

  // 菜单项按压 + 接口等待 loading（同步动作立即关闭 / Promise 动作等待 settle 后关闭），
  // 键匹配契约与历史故障见 useMenuItemPress.ts 文件头
  const { loadingKey, handleItemPress } = useMenuItemPress({
    items,
    onItemPress,
    closeMenu,
    dismissKeyboardIfNeeded,
    menuVisible: visible,
  });

  // 浮层宽度（2026-11-05 真机实证重做）：ScrollView 是 overflow scroll 容器，Yoga
  // 不向上传播 intrinsic 宽（CSS §4.5 scroll 容器 auto-min = 0），自动宽度浮层靠
  // 子内容「自动撑大」不可行——面板恒塌 styles.dropdown 的 minWidth 120 地板、长标题
  // 截断（此前只改 copyWrapper 样式的修复在真机无效，Jest 无 Yoga 布局未暴露）。
  // 现由 Portal 级隐藏测量层（DropdownPanel.showMeasureLayer）实测内容宽，clamp
  // 定位 maxWidth 后显式下发 panelWidth。解算收口在 useDropdownPanelWidth。
  const { panelWidth, onContentMeasure } = useDropdownPanelWidth({
    isAutoWidthPanel,
    maxWidthCap:
      typeof dropdownPosition.maxWidth === 'number' &&
      dropdownPosition.maxWidth > 0
        ? dropdownPosition.maxWidth
        : undefined,
  });

  return (
    <View
      ref={triggerRef}
      collapsable={false}
      onLayout={stickyScrollOffsetRef ? onTriggerLayout : undefined}
      style={[styles.container, containerStyle]}
      testID={testID}
    >
      {disableTriggerPress ? (
        trigger(handlePress, visible)
      ) : (
        <AppPressable onPress={handlePress}>
          {trigger(handlePress, visible)}
        </AppPressable>
      )}
      {isDrawerPresentation ? (
        <DropdownDrawer
          visible={visible}
          onClose={closeMenu}
          title={drawerTitle}
          height={drawerHeight}
          drawerSearch={drawerSearch}
          premeasureKey={drawerPremeasureKey}
          pullToClose={drawerPullToClose}
          selectedItemIndex={selectedItemIndex}
          fixedItemHeight={fixedItemHeight}
          items={items}
          header={header}
          footer={footer}
          emptyComponent={emptyComponent}
          loadingKey={loadingKey}
          itemNumberOfLines={itemNumberOfLines}
          onItemPress={handleItemPress}
          showIconSlot={showIconSlot}
        />
      ) : renderVisible && rect ? (
        <DropdownPanel
          virtualized={virtualized}
          contentReady={contentReady}
          selectedItemIndex={selectedItemIndex}
          animatedStyle={animatedStyle}
          contentStyle={contentStyle}
          scrollContentStyle={scrollContentStyle}
          panelBackground={panelBackground}
          dropdownMaxHeight={dropdownMaxHeight}
          dropdownPosition={dropdownPosition}
          panelWidth={panelWidth}
          horizontalContentMinWidth={horizontalContentMinWidth}
          onContentMeasure={onContentMeasure}
          showMeasureLayer={isAutoWidthPanel && !virtualized}
          dismissKeyboardIfNeeded={dismissKeyboardIfNeeded}
          hideBackdrop={hideBackdrop}
          footer={footer}
          header={header}
          pinnedHeader={pinnedHeader}
          itemNumberOfLines={itemNumberOfLines}
          items={items}
          loadingKey={loadingKey}
          onClose={closeMenu}
          onItemLayout={handleItemLayout}
          onItemPress={handleItemPress}
          scrollRef={scrollRef}
          showIconSlot={showIconSlot}
          shouldDismissKeyboardFirst={shouldDismissKeyboardFirst}
        />
      ) : null}
    </View>
  );
}
