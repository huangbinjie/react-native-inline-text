/**
 * @author zhengzhu
 * @date 2026-10-29
 * @description 响应式统一引擎：全 App **唯一一条** `Dimensions` change 订阅，
 *              把「依赖屏幕宽度的布局特征」收敛为派生特征 atoms——启动算一次、
 *              宽度不变零计算、值翻转（或数值变化）才通知消费方。
 *
 * ## 三层结构
 *
 * 1. **原始层**：`windowWidthAtom` / `windowHeightAtom`——window 宽高原值，
 *    变化才写（宽度变化驱动全部特征重判；高度变化只波及依赖高度的量）。
 * 2. **特征层**（派生 atom，jotai 默认 Object.is 相等判定 → 值不变不通知）：
 *    - `responsiveTierAtom`：三档档位（small/medium/large），**翻转才通知**；
 *    - `isLandscapeAtom`：横竖屏（width > height），翻转才通知；
 *    - `screenHorizontalPaddingAtom`：统一横向边距（iPad 64 / iPhone 16，
 *      宽屏自动扩边距居中 972；横/纵屏两组常量模块级预计算）；
 *    - `overlayModalWidthAtom`：medium+ 居中弹窗宽 = 内容区 × 0.8
 *      （small 档 undefined → 贴底抽屉满宽），数值变化才通知。
 * 3. **绑定层**：`useResponsiveStoreValue`——`useSyncExternalStore` +
 *    WeakMap 缓存的模块级稳定 subscribe/getSnapshot，渲染期零计算。
 *
 * ## 与浮层口径的关系（小屏抽屉 / 中大弹窗 / 提示框 400）
 *
 * - **small 档**：浮层走贴底抽屉（满宽）；`overlayModalWidthAtom` 为 undefined；
 * - **medium+**：浮层默认居中弹窗（`useDrawerMetrics.modal ?? isWideLayout`），
 *   宽 = `overlayModalWidthAtom`（内容区 × 0.8）；
 * - **提示/确认类**：固定 `CONFIRM_DRAWER_MODAL_WIDTH`（400 常量，零计算）。
 *   三种口径的「判定」全部来自本引擎特征，宽度相关计算全 App 只发生一次。
 *
 * ## 不属于本引擎的（有意保留 `useWindowDimensions`）
 *
 * 动画位移目标（抽屉 screenHeight）、浮层定位（DropdownMenu/AppTooltip）、
 * 表单滚动定位等需要**实时任意维度值**的场景继续用 RN `useWindowDimensions`
 * （其内部同为 Dimensions 订阅， RN 已多路复用，不产生额外原生订阅）。
 * 引擎只收口「布局特征」，不收口「实时测量」。
 */
import { type Atom, atom } from 'jotai';
import { useSyncExternalStore } from 'react';
import { Dimensions } from 'react-native';

import {
  IPAD_CONTENT_INSET,
  IPAD_CONTENT_MAX_WIDTH,
  IPAD_MODAL_WIDTH_RATIO,
  SCREEN_HORIZONTAL_PADDING,
} from "../../constants/layout";
import {
  RESPONSIVE_TIER,
  type ResponsiveTier,
  resolveResponsiveTier,
} from "../../constants/responsive";
import { getAtomValue, jotaiStore, setAtomValue } from "../../store";

import { IS_IPAD } from './useIsTablet';

// ── 原始层：window 宽高 atoms（一条订阅，变化才写）────────────────────
//
// 数据源与 RN `useWindowDimensions` 一致（其内部同样是 Dimensions 订阅），差异
// 在通知粒度：特征层消费方只在**特征值变化**时收到通知——旋转动画的中间宽度、
// 同档区间内的宽度变化、纯高度变化（键盘无关，window 尺寸不含键盘）都到不了
// 消费方，消除重复计算与整树布局抖动。

/** 当前 window 宽（px）。原始层：Dimensions change 且值变化才写。 */
export const windowWidthAtom = atom(Dimensions.get('window').width);

/** 当前 window 高（px）。原始层：Dimensions change 且值变化才写。 */
export const windowHeightAtom = atom(Dimensions.get('window').height);

Dimensions.addEventListener(
  'change',
  (dimensions: { window: { width: number; height: number } }) => {
    const { width, height } = dimensions.window;
    if (width !== getAtomValue(windowWidthAtom)) {
      setAtomValue(windowWidthAtom, width);
    }
    if (height !== getAtomValue(windowHeightAtom)) {
      setAtomValue(windowHeightAtom, height);
    }
  },
);

// ── 特征层：档位 / 横竖屏 / 横向边距 / 居中弹窗宽（值不变不通知）──────

/**
 * 当前响应Tier常量（Jotai 全局 store；启动算一次，档位**翻转**才通知）。
 *
 * 派生自 `windowWidthAtom`：同档区间内的宽度变化（含旋转动画中间值、分屏拖拽）
 * 经 jotai Object.is 相等判定不触发通知，消费方零 re-render——Tier 与宽度
 * 解耦的部分由 `resolveResponsiveTier` 承担，计算时机由本 atom 收口。
 * 消费方：`useResponsiveState`（hook）/ `getCurrentResponsiveTier`（命令式）。
 */
export const responsiveTierAtom = atom<ResponsiveTier>(get =>
  resolveResponsiveTier(get(windowWidthAtom)),
);

/** 横竖屏特征（width > height）：翻转才通知，纯高度变化零波及。 */
export const isLandscapeAtom = atom<boolean>(
  get => get(windowWidthAtom) > get(windowHeightAtom),
);

// ── 统一横向边距：模块级预计算横屏/纵屏两个常量，atom 仅按方向派生 ──
// 取物理屏宽（取 max 确保得到横屏宽）。物理屏尺寸固定 → 启动算一次，永不重算。
const { width: screenW, height: screenH } = Dimensions.get('screen');
const landscapeWidth = Math.max(screenW, screenH);
const basePadding = IS_IPAD ? IPAD_CONTENT_INSET : SCREEN_HORIZONTAL_PADDING;
const landscapeAvailable = landscapeWidth - basePadding * 2;

const LANDSCAPE_PADDING =
  landscapeAvailable <= IPAD_CONTENT_MAX_WIDTH
    ? basePadding
    : basePadding + (landscapeAvailable - IPAD_CONTENT_MAX_WIDTH) / 2;
const PORTRAIT_PADDING = basePadding;

/**
 * 屏幕内容横向边距（px）：iPad 基础 64 / iPhone 16；宽屏自动扩边距使内容
 * 居中于 972。横/纵屏两组常量模块级预计算，atom 按方向派生（旋转翻转才通知）。
 * 全 App 唯一来源，禁止各处重复计算（消费方 `useScreenHorizontalPadding`）。
 */
export const screenHorizontalPaddingAtom = atom<number>(get =>
  get(isLandscapeAtom) ? LANDSCAPE_PADDING : PORTRAIT_PADDING,
);

/**
 * medium+ 居中弹窗宽度 = 内容区宽度 × IPAD_MODAL_WIDTH_RATIO；
 * small（iPhone / Duo 折叠 / 窄窗口）为 undefined（浮层走贴底抽屉满宽）。
 * 派生自宽度 + 档位 + 边距：宽度不变零计算，数值变化才通知。随渲染宽度动态
 * 判定，与设备类型解耦（历史名保留 useIpadOverlayModalWidth，语义已扩展到
 * 所有 medium+ 宽度）。
 * 提示/确认类弹窗（ConfirmDrawer / DateTimeField / AlertDialog / ConfirmModal）
 * 已统一走 CONFIRM_DRAWER_MODAL_WIDTH 固定宽，不消费本 atom；余下消费方：
 * AppDrawer modal / AppModal / Snackbar / ManageMediaContent（网格容器）/
 * DateRangePicker（仅作浮层宽度上限钳制）。
 */
export const overlayModalWidthAtom = atom<number | undefined>(get => {
  const width = get(windowWidthAtom);
  if (resolveResponsiveTier(width) === RESPONSIVE_TIER.SMALL) {
    return undefined;
  }
  const padding = get(screenHorizontalPaddingAtom);
  return Math.round((width - padding * 2) * IPAD_MODAL_WIDTH_RATIO);
});

// ── 绑定层：useSyncExternalStore + 模块级稳定引用 ────────────────────
//
// 绑定用 `useSyncExternalStore` + `jotaiStore.sub` 而非 `useAtomValue`：
// 后者订阅后在 effect 里无条件补一轮渲染（jotai 挂载期标准行为，档位消费者
// 遍布 Typography/AppIcon 等基础组件，整树多一轮渲染无谓且会吃掉动画时序余量）；
// 裸 store 订阅的 getSnapshot 恒返回缓存的原始值，挂载期零额外渲染，通知严格
// 等于特征值变化。subscribe/getSnapshot 必须模块级稳定引用：内联箭头函数每次
// 渲染都是新身份，会让 useSyncExternalStore 在每次渲染后重订阅（无谓的 effect
// churn），故按 atom 用 WeakMap 缓存绑定对。

interface ResponsiveStoreBinding<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
}

const bindingCache = new WeakMap<
  Atom<unknown>,
  ResponsiveStoreBinding<unknown>
>();

function getStoreBinding<T>(a: Atom<T>): ResponsiveStoreBinding<T> {
  const cached = bindingCache.get(a) as ResponsiveStoreBinding<T> | undefined;
  if (cached) {
    return cached;
  }
  const binding: ResponsiveStoreBinding<T> = {
    subscribe: (listener: () => void): (() => void) =>
      jotaiStore.sub(a, listener),
    getSnapshot: (): T => getAtomValue(a),
  };
  bindingCache.set(a, binding as ResponsiveStoreBinding<unknown>);
  return binding;
}

/**
 * 订阅响应式引擎特征 atom（渲染期零计算，特征值变化才 re-render）。
 *
 * 组件一律经各特征 hook 消费（`useResponsiveState` / `useIsLandscape` /
 * `useScreenHorizontalPadding` / `useIpadOverlayModalWidth`）；本函数供这些
 * hook 薄绑定，勿在业务组件直接调 atom。
 */
export function useResponsiveStoreValue<T>(a: Atom<T>): T {
  const { subscribe, getSnapshot } = getStoreBinding(a);
  return useSyncExternalStore(subscribe, getSnapshot);
}
