/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉内容生命周期（AppDrawer / FullScreenDrawer 共享）：把「开关动画 × 内容挂载」
 *              的三层时序收敛到一处，两个抽屉此前各写一份完全同构的实现。
 *
 *              三层时序（由外到内）：
 *              1. `shouldRenderContent`：整抽屉是否在树里。`destroyOnClose` 时关闭后等
 *                 `animationDuration`（收起动画结束）才 false，避免收起动画期间内容闪断。
 *              2. `renderedBody` = children：`deferContentMount` 时开启动画首帧不挂，
 *                 下一帧（rAF）才挂——避免复杂子树的首次渲染吞掉抽屉首帧动画。
 *              3. `renderedDeferred` = deferredContent：**开启动画结束后**才挂载（重内容
 *                 与滑入动画错开），关闭期间不复位（保持挂载到整体卸载，避免重内容先消失）。
 *
 *              关闭期间两区都取「冻结值」（`snapshotChildren` / `snapshotDeferred`），
 *              不从新 props 取内容——否则收起动画会被重内容的重渲染打断（如关闭时父层把
 *              `editGuest` 置空，抽屉滑出过程会闪一下空内容）。
 *              冻结在**可见性翻转的那一刻**用渲染期 setState 记录（React 官方的
 *              「props 变化时调整 state」模式，同 SettingsDrawer 的 prevVisible 复位）：
 *              只在 true→false 那一次触发，不会随每次 children 变化引发额外渲染。
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';

export interface UseDrawerContentLifecycleOptions {
  /** 抽屉可见性（受控） */
  visible: boolean;
  /** 开关动画时长（ms）：收起后多久卸载、开启动画多久后挂延迟区 */
  animationDuration: number;
  /** 关闭时是否销毁内容（false = 关闭后内容常驻） */
  destroyOnClose: boolean;
  /** 是否把 children 的首帧挂载推迟一帧（减少复杂内容吞掉首帧动画的概率） */
  deferContentMount: boolean;
  /** 上部即时区内容 */
  children: ReactNode;
  /** 下部延迟区内容（开启动画结束后挂载）；不传则永远为 null */
  deferredContent?: ReactNode;
  /** 自定义容器的数据面（如 FlatList data/renderItem/header），与 JSX 同时冻结。 */
  containerProps?: Record<string, unknown>;
}

export interface UseDrawerContentLifecycleResult {
  /** 整抽屉是否渲染（false 时调用方直接 return null） */
  shouldRenderContent: boolean;
  /** 上部即时区（已按 deferContentMount / 关闭冻结规则解析） */
  renderedBody: ReactNode;
  /** 下部延迟区（body 就绪 + 开启动画结束才非 null） */
  renderedDeferred: ReactNode;
  /** 关闭期间取最后可见时的数据面，避免父层清空 data 导致滑出闪空。 */
  renderedContainerProps?: Record<string, unknown>;
  /** 延迟区是否就绪（开启动画结束 + 本次开启）：供 footer 等外观层与之同 gate，
   *  保持延迟渲染的边界在「延迟区」与「外框（header/footer/background）」之间一致。 */
  showDeferredContent: boolean;
}

export function useDrawerContentLifecycle({
  visible,
  animationDuration,
  destroyOnClose,
  deferContentMount,
  children,
  deferredContent,
  containerProps,
}: UseDrawerContentLifecycleOptions): UseDrawerContentLifecycleResult {
  // ── 1) 可见性翻转（渲染期派生，官方「props 变化时调整 state」模式）──
  // 每次「打开」递增 epoch：用于把「本次开启的动画」与历史计时结果区分开，
  // 从而无需在各 effect 里做同步复位（复位由 epoch 不等自然表达，避免级联渲染）。
  const [openEpoch, setOpenEpoch] = useState(visible ? 1 : 0);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (visible) {
      setOpenEpoch(epoch => epoch + 1);
    }
  }

  // 关闭动画期间使用的冻结内容（见文件头注释）：写入只在可见时发生，故关闭期间
  // 恒读到最后一次可见时的内容——父层在 visible=false 的同一提交里把内容置空
  // （如清空 editGuest）也不会让滑出过程闪一下空内容。
  // ⚠️ 此处有意读 ref 参与渲染（下方 return 会让 taint 传播到调用方），故 return 前
  // 关掉 react-hooks/refs：「冻结上次可见内容」必须跨渲染保留且**不触发额外渲染**
  // ——用 state 做同样的事会让每次父层渲染（如搜索输入）都多一轮渲染。
  const snapshotRef = useRef({ children, deferredContent, containerProps });
  useEffect(() => {
    if (visible) {
      snapshotRef.current = { children, deferredContent, containerProps };
    }
  }, [visible, children, deferredContent, containerProps]);
  const frozen = snapshotRef.current;

  // ── 2) 整抽屉是否在树里 ──
  // 关闭后等收起动画结束再卸载：closedEpoch 记「已完成收起动画的那次开启」，
  // 用 closedEpoch === openEpoch 表达「本次开启的收起动画已结束」。
  const [closedEpoch, setClosedEpoch] = useState(0);
  useEffect(() => {
    if (visible) {
      return;
    }
    const timer = setTimeout(
      () => setClosedEpoch(openEpoch),
      animationDuration,
    );
    return () => clearTimeout(timer);
  }, [visible, openEpoch, animationDuration]);

  const hasOpened = openEpoch > 0;
  const shouldRenderContent =
    visible ||
    // 打开过才谈「关闭后是否保留」；从未打开过（openEpoch 0）恒不渲染
    (hasOpened && (!destroyOnClose || closedEpoch !== openEpoch));

  // ── 3) 上部即时区 ──
  // deferContentMount：打开后的首帧不挂 children，下一帧（rAF）再挂，避免复杂子树
  // 的首帧渲染吞掉抽屉开启动画。
  const [frameEpoch, setFrameEpoch] = useState(-1);
  useEffect(() => {
    if (!visible || !deferContentMount) {
      return;
    }
    const frameId = requestAnimationFrame(() => setFrameEpoch(openEpoch));
    return () => cancelAnimationFrame(frameId);
  }, [visible, deferContentMount, openEpoch]);

  const bodyReady = !deferContentMount || frameEpoch === openEpoch;
  const shouldRenderBody =
    shouldRenderContent &&
    (visible || !destroyOnClose
      ? bodyReady
      : // 关闭中（收起动画未结束）：保持挂载，避免内容先消失
        closedEpoch !== openEpoch);

  // ── 4) 下部延迟渲染区 ──
  // 仅「本次开启」的动画跑完才挂载；关闭**不复位**（滑出动画期间保持挂载、不闪断），
  // 重开时 epoch 变化自动回到未就绪。
  const [deferredEpoch, setDeferredEpoch] = useState(-1);
  useEffect(() => {
    if (!visible) {
      return;
    }
    const timer = setTimeout(
      () => setDeferredEpoch(openEpoch),
      animationDuration,
    );
    return () => clearTimeout(timer);
  }, [visible, openEpoch, animationDuration]);

  const showDeferredContent = deferredEpoch === openEpoch && openEpoch > 0;

  let renderedBody: ReactNode = null;
  if (shouldRenderBody) {
    renderedBody = visible ? children : frozen.children;
  }

  let renderedDeferred: ReactNode = null;
  if (shouldRenderBody && showDeferredContent) {
    renderedDeferred = visible ? deferredContent : frozen.deferredContent;
  }

  /* eslint-disable react-hooks/refs -- 见上方 snapshotRef 注释：冻结内容是刻意的非幂等渲染 */
  return {
    shouldRenderContent,
    renderedBody,
    renderedDeferred,
    renderedContainerProps: visible ? containerProps : frozen.containerProps,
    showDeferredContent,
  };
  /* eslint-enable react-hooks/refs */
}
