/**
 * 表单字段定位 —— 把字段节点滚动到**可见区域垂直居中**（`Form.scrollNodeToScreenCenter` 的实现）。
 *
 * @date 2026-10-14
 * @description 字段只交付自己的节点，坐标测量与滚动全部在这里完成。两条路径：
 *
 * ## 主路径：内容坐标（`measureLayout`，无偏移镜像）
 * `node.measureLayout(滚动容器的内容视图)` 直接量出字段在**滚动内容坐标系**中的 y ——
 * 内容坐标天然不含「当前滚动偏移」，也不含「滚动容器自身在窗口中的位置（header 高度）」，
 * 一次原生测量即得，**没有需要跨时刻对齐的第二个数据源**。
 * RN 自身的键盘滚动就是这套（`Libraries/Components/ScrollView/ScrollView.js` 的
 * `scrollResponderScrollNativeHandleToKeyboard` → `_inputMeasureAndScrollToKeyboard`：把
 * `measureLayout(this._innerView.nativeInstance)` 量到的 `top` **直接当 `scrollTo({ y })` 用**）。
 *
 * ## 为什么旧实现（窗口坐标 + 偏移镜像）会「首次定位必错、之后再点就正常」
 * 旧式换算：`目标 = 偏移镜像 + measureInWindow 的窗口 y − 屏高/2 + 字段高/2`，两个独立异步源
 * **采样时刻不同**，任一错位目标就偏掉：
 * - **偏移镜像**（滚动容器 onScroll 喂入的 `scrollOffsetRef`）只在**我们自己发起 scrollTo 之后**
 *   才保证与真实偏移一致（那时才有连续的 onScroll）。用户/键盘驱动的滚动
 *   （`KeyboardAwareScrollView` 在 UI 线程用 worklet `scrollTo` 把聚焦输入框顶到键盘之上）、
 *   容器重挂载归零，都可能让镜像停在旧值 → 目标偏小、被原生钳到 0 附近 →
 *   **错误字段落到视口下方/键盘之后看不见**；而这次错误滚动本身会把镜像刷新 → 之后再点就正常。
 * - **窗口 y 含滚动容器自身的 window y**（产品编辑器 Basic 的 sticky Tabs header）→ 目标系统性偏大。
 *
 * 同类先例：`molecules/editor/hooks/useScrollPopoverIntoView.ts`（量滚动容器自身的窗口矩形、
 * 用 delta 而非绝对窗口 y 换算 —— 正是为了绕开「容器在窗口中的位置」）。
 *
 * ## 可见区域：视口 ∩ 键盘上沿
 * 居中基准不是屏高，而是**滚动容器视口**与**键盘上沿**（`Keyboard.metrics().screenY`，与 RN 自身
 * 键盘滚动同口径）的交集 —— 键盘弹起时错误行（在输入框正下方）否则会落在键盘之后。
 *
 * ## 逃生口
 * 滚动容器不暴露原生节点（`getInnerViewRef` / `getNativeScrollRef` 都没有，例如自定义滚动容器
 * 或测试桩）时，退回旧的「窗口坐标 + 偏移镜像」换算（`scrollNodeByWindowRect`）—— 保证
 * 「定位」这件事在任何容器上都不会彻底失效，代价是该路径仍有上述竞态。
 */
import { isFunction } from 'es-toolkit';
import { Dimensions, Keyboard } from 'react-native';

import { logDebug } from "../../../../utils/system/logger";

const LOG_TAG = 'FormScrollIntoView';

/**
 * 原生测量回调的超时（ms）。
 *
 * 为何需要：新架构 `measureLayout` 的祖先必须是原生宿主实例，否则**两个回调都不调用**
 * （`ReactNativeElement.measureLayout` 只打 DEV 警告就 return）。没有超时兜底，
 * 逃生口就永远不会被触发（字段静默不滚动）。
 */
const MEASURE_TIMEOUT_MS = 250;

/** 测量值必须是有限数（`isNumber(NaN)` 为 true，故不用它） */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** 可测量的原生节点（新架构下 `measureInWindow` / `measureLayout` 都在宿主实例上） */
export interface MeasurableNode {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
  measureLayout?: (
    relativeTo: unknown,
    onSuccess: (x: number, y: number, width: number, height: number) => void,
    onFail?: () => void,
  ) => void;
}

/** 具备定位所需能力的滚动容器（`FormKeyboardAwareScrollView` 注册进来的 ref） */
export interface ScrollableScrollView {
  scrollTo?: (options: { y: number; animated?: boolean }) => void;
  getInnerViewRef?: () => unknown;
  getNativeScrollRef?: () => unknown;
}

/** 节点在**窗口坐标系**中的矩形（`measureInWindow`） */
export interface NodeWindowRect {
  pageY: number;
  height: number;
}

/** 节点在**滚动内容坐标系**中的矩形（`measureLayout`） */
export interface NodeContentRect {
  y: number;
  height: number;
}

/** 滚动容器上可用于测量的原生节点 */
export interface ScrollViewMeasureHosts {
  /** `measureLayout` 的祖先（内容视图）—— 量出来的即内容坐标 */
  contentAncestor: unknown;
  /** 视口宿主（量窗口矩形 → 可见区域上沿与高度） */
  viewportHost: unknown;
}

/**
 * 解析滚动容器上的原生测量节点。
 *
 * RN 0.86 的 `ScrollView` 实例提供：
 * - `getInnerViewRef()` → 内容视图（RN 自身键盘滚动用的 `measureLayout` 祖先）
 * - `getNativeScrollRef()` → 滚动容器宿主（量视口窗口矩形）
 *
 * 返回 null 表示容器不暴露原生节点 → 调用方走逃生口。
 */
export function resolveScrollViewMeasureHosts(
  scrollView: unknown,
): ScrollViewMeasureHosts | null {
  if (scrollView == null || typeof scrollView !== 'object') {
    return null;
  }

  const candidate = scrollView as ScrollableScrollView;
  const scrollHost = isFunction(candidate.getNativeScrollRef)
    ? candidate.getNativeScrollRef()
    : null;
  const contentRef = isFunction(candidate.getInnerViewRef)
    ? candidate.getInnerViewRef()
    : null;

  // 内容视图与滚动容器宿主同源（内容视图就在宿主的 (0,0)），二者任一都能当
  // measureLayout 的祖先 → 得到内容坐标
  const contentAncestor = contentRef ?? scrollHost;
  if (contentAncestor == null) {
    return null;
  }

  return {
    contentAncestor,
    viewportHost: scrollHost ?? contentAncestor,
  };
}

/** 键盘上沿（屏幕坐标）；键盘未弹起 / 环境不支持时 null */
export function resolveKeyboardTop(): number | null {
  const metrics = isFunction(Keyboard.metrics) ? Keyboard.metrics() : null;
  return isFiniteNumber(metrics?.screenY) ? metrics.screenY : null;
}

/**
 * 可见高度 = 视口高度 ∩ 键盘上沿。
 *
 * `keyboardTop` 为屏幕坐标；键盘未弹起、或在视口之上（异常值）时不做裁剪。
 */
export function resolveVisibleHeight({
  viewportPageY,
  viewportHeight,
  keyboardTop,
}: {
  viewportPageY: number;
  viewportHeight: number;
  keyboardTop: number | null;
}): number {
  const viewportBottom = viewportPageY + viewportHeight;
  const visibleBottom =
    keyboardTop != null && keyboardTop > viewportPageY
      ? Math.min(viewportBottom, keyboardTop)
      : viewportBottom;

  return Math.max(0, visibleBottom - viewportPageY);
}

/** 目标偏移 = 内容 y − 可见高度/2 + 字段高/2（下限 0），即滚动后字段在可见区域垂直居中 */
export function resolveScrollTargetY({
  contentY,
  fieldHeight,
  visibleHeight,
}: {
  contentY: number;
  fieldHeight: number;
  visibleHeight: number;
}): number {
  return Math.max(0, contentY - visibleHeight / 2 + fieldHeight / 2);
}

/** 带超时的原生测量包装：拿不到 / 抛错 / 回调值非法 / 超时 → null */
function measureWithTimeout<T>(
  run: (settle: (value: T | null) => void) => void,
): Promise<T | null> {
  return new Promise<T | null>(resolve => {
    let settled = false;

    const settle = (value: T | null) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(value);
    };

    const timer = setTimeout(() => settle(null), MEASURE_TIMEOUT_MS);
    // 兜底超时不拖住进程退出（Node/jest 下挂起的定时器会让 worker 无法优雅退出；
    // RN 的 setTimeout 返回 number、没有 unref，可选调用即天然跳过）
    (timer as { unref?: () => void }).unref?.();

    // 原生回调到达即取消超时；回调可能被调用多次，`settled` 保证只生效一次
    const settleAndClearTimer = (value: T | null) => {
      clearTimeout(timer);
      settle(value);
    };

    try {
      run(settleAndClearTimer);
    } catch {
      settleAndClearTimer(null);
    }
  });
}

/** `measureInWindow` → 窗口矩形（拿不到 → null） */
export function measureNodeInWindow(
  node: unknown,
): Promise<NodeWindowRect | null> {
  const measurable = node as MeasurableNode | null;
  if (!isFunction(measurable?.measureInWindow)) {
    return Promise.resolve(null);
  }

  return measureWithTimeout<NodeWindowRect>(settle => {
    // 必须 dot-call（保留 this 绑定）：native host method 丢失 this 会静默不回调
    measurable.measureInWindow?.((_x, y, _w, h) => {
      settle(
        isFiniteNumber(y) && isFiniteNumber(h) ? { pageY: y, height: h } : null,
      );
    });
  });
}

/** `measureLayout(ancestor)` → 内容矩形（拿不到 → null） */
export function measureNodeInContent(
  node: unknown,
  ancestor: unknown,
): Promise<NodeContentRect | null> {
  const measurable = node as MeasurableNode | null;
  if (!isFunction(measurable?.measureLayout) || ancestor == null) {
    return Promise.resolve(null);
  }

  return measureWithTimeout<NodeContentRect>(settle => {
    measurable.measureLayout?.(
      ancestor,
      (_x, y, _w, h) => {
        settle(
          isFiniteNumber(y) && isFiniteNumber(h) ? { y, height: h } : null,
        );
      },
      () => settle(null),
    );
  });
}

export interface ScrollNodeIntoViewOptions {
  /** 字段节点（`FormFieldContainer` 的容器 View） */
  node: unknown;
  /** 注册到 Form 的滚动容器（`FormKeyboardAwareScrollView` 的 ref） */
  scrollView: unknown;
  /** 当前内容偏移（仅逃生口路径使用） */
  getScrollOffset: () => number;
}

/** 视口量不到时的兜底可见高度（旧口径：整屏高） */
function resolveFallbackVisibleHeight(): number {
  return Dimensions.get('window').height;
}

/**
 * 逃生口：滚动容器不暴露原生测量节点时，用「窗口坐标 + 偏移镜像」换算。
 * ⚠️ 该路径保留了头注释里描述的竞态（首次定位可能被钳到 0），仅在主路径不可用时使用。
 */
function scrollNodeByWindowRect({
  node,
  scrollView,
  getScrollOffset,
}: ScrollNodeIntoViewOptions): void {
  const target = scrollView as ScrollableScrollView;
  void measureNodeInWindow(node).then(rect => {
    if (!rect || !isFunction(target.scrollTo)) {
      return;
    }

    target.scrollTo?.({
      y: resolveScrollTargetY({
        contentY: getScrollOffset() + rect.pageY,
        fieldHeight: rect.height,
        visibleHeight: resolveFallbackVisibleHeight(),
      }),
      animated: true,
    });
  });
}

/**
 * 把字段节点滚动到可见区域垂直居中。
 *
 * 主路径（内容坐标）→ 拿不到内容矩形时退回逃生口（窗口坐标 + 偏移镜像）。
 */
export function scrollNodeIntoView(options: ScrollNodeIntoViewOptions): void {
  const { node, scrollView } = options;
  if (node == null || scrollView == null) {
    return;
  }

  const hosts = resolveScrollViewMeasureHosts(scrollView);
  if (!hosts) {
    logDebug(LOG_TAG, '滚动容器无原生测量节点 → 退回窗口坐标换算');
    scrollNodeByWindowRect(options);
    return;
  }

  void Promise.all([
    measureNodeInWindow(hosts.viewportHost),
    measureNodeInContent(node, hosts.contentAncestor),
  ]).then(([viewport, contentRect]) => {
    if (!contentRect) {
      logDebug(LOG_TAG, 'measureLayout 不可用 → 退回窗口坐标换算');
      scrollNodeByWindowRect(options);
      return;
    }

    const target = scrollView as ScrollableScrollView;
    if (!isFunction(target.scrollTo)) {
      return;
    }

    // 视口量不到时不套键盘裁剪：键盘上沿是屏幕坐标，与未知的视口上沿混算会得出错误高度
    const keyboardTop = viewport ? resolveKeyboardTop() : null;

    target.scrollTo?.({
      y: resolveScrollTargetY({
        contentY: contentRect.y,
        fieldHeight: contentRect.height,
        visibleHeight: viewport
          ? resolveVisibleHeight({
              viewportPageY: viewport.pageY,
              viewportHeight: viewport.height,
              keyboardTop,
            })
          : resolveFallbackVisibleHeight(),
      }),
      animated: true,
    });
  });
}
