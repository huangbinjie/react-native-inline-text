/**
 * 判断触摸事件是否落在「当前 focus 的输入框」身上。
 *
 * 设计目的：全局/抽屉级的 `onStartShouldSetResponderCapture` 会无差别
 * `currentlyFocusedInput().blur()`，用于点击空白处收键盘、并触发受控 input 的 onBlur
 * 回写数据。但它会把"点击当前 focus 的 input 本身"也误伤：
 *  - iPad 浮动键盘下，按下输入框立即 blur 又被原生 focus 抬起 →「键盘收起又出来」
 *  - 长按 / 双击选区、移动光标等原生手势直接失效
 *
 * 解法：比较 nativeEvent.target（命中目标的 reactTag 字符串）与 active input 自身的
 * reactTag，相同就视为"点在 focus input 自身上"，调用方据此跳过 blur。
 *
 * 注意：
 *  - `e.nativeEvent.target` 在 RN 里是 string（reactTag 的字符串形式），需 Number 化比对
 *  - `currentlyFocusedInput()` 可能返回 null（无焦点或键盘未注册到 RN），此时函数返回 false，
 *    由调用方决定行为
 *  - 入参允许 undefined：Root/AppDrawer 的 responder handler 类型签名上事件对象是可选
 *
 * === 全局 blur 禁用 API ===
 *
 * 部分场景下不希望被「点击外部自动 blur」接管：
 *  - 富文本 editor：输入时要操作工具栏（加粗/插入图片/换颜色），点工具栏不能让键盘关
 *  - 输入时挂浮层、自定义键盘流程等
 *
 * 提供：
 *  - `usePreventGlobalTouchBlur(enabled)`：声明式 hook，组件 mount 时占据一个 session，
 *    enabled=false / unmount 时自动释放；多个 hook session 互不干扰
 *  - `setGlobalTouchBlurDisabled(boolean)`：命令式 setter，用于非 React 上下文
 *    （如 native bridge 的 focus/blur 回调、模块初始化等）
 *
 * 禁用期间，所有的 `blurActiveInputUnlessTouchOnIt` 调用都会直接 return（完全不 blur），
 * 让 editor 自己管理 input 的 focus 生命周期。普通表单抽屉用默认行为不受影响。
 */
import { useEffect } from 'react';
import type * as React from 'react';
import { TextInput, findNodeHandle } from 'react-native';

type TouchEventLike = {
  nativeEvent?: {
    target?: unknown;
  };
};

// ──────────────────────────────────────────────────────────────────────────
// 全局 blur 禁用：多 session 占位，每个 session 一个唯一 id，互不影响。
// 用 Set<number> 而非 boolean：允许多个 hook/调用方同时占位，谁先 unmount 都不影响其他方
// ──────────────────────────────────────────────────────────────────────────
const preventBlurSessions = new Set<number>();
let nextPreventBlurSessionId = 1;

export function isGlobalTouchBlurDisabled(): boolean {
  return preventBlurSessions.size > 0;
}

/**
 * 命令式禁用/启用全局 touch-to-blur。
 *
 * 用于非 React 上下文（native bridge 回调、模块初始化等）。
 * React 组件优先用 `usePreventGlobalTouchBlur`，它会自动随生命周期释放 session。
 *
 * 注意：每次调用会新增/移除一个 session（而非"绝对开关"），
 * 多次 `setGlobalTouchBlurDisabled(true)` 后需要相同次数的 `false` 才会真正解除；
 * 这是为了避免多个调用方互相覆盖对方的禁用意图。
 *
 * @returns 释放当前 session 的 cleanup 函数（仅 `disabled=true` 时有意义，可省略返回值不用）
 */
export function setGlobalTouchBlurDisabled(disabled: boolean): () => void {
  if (disabled) {
    const id = nextPreventBlurSessionId++;
    preventBlurSessions.add(id);
    return () => {
      preventBlurSessions.delete(id);
    };
  }
  // disabled=false 时本身没有占据 session，返回 noop（典型用法是 hold 上一次 true 调用返回的 cleanup）
  return () => {};
}

/**
 * 声明式禁用全局 touch-to-blur 的 hook。
 *
 * 场景：editor / 复杂输入流，不希望"点击其他区域自动 blur 当前 input"。
 * 当 `enabled = true` 时占据一个 session，全局任何位置点击都不会触发
 * `blurActiveInputUnlessTouchOnIt` 的 blur；unmount 或 enabled 转 false 时自动释放。
 *
 * 多组件同时启用互不干扰：用 id 集合而非 boolean，谁先 unmount 都不影响其他方。
 *
 * @example
 * ```tsx
 * function RichTextEditor({ isEditing }) {
 *   usePreventGlobalTouchBlur(isEditing); // 编辑态下，点击工具栏不会失焦
 *   return <Editor ... />;
 * }
 * ```
 */
export function usePreventGlobalTouchBlur(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const id = nextPreventBlurSessionId++;
    preventBlurSessions.add(id);
    return () => {
      preventBlurSessions.delete(id);
    };
  }, [enabled]);
}

// ──────────────────────────────────────────────────────────────────────────
// 触摸命中判断 + 便捷 blur 封装
// ──────────────────────────────────────────────────────────────────────────

export function isTouchOnActiveInput(e: TouchEventLike | undefined): boolean {
  const activeInput = TextInput.State.currentlyFocusedInput();
  if (!activeInput) {
    return false;
  }

  const rawTarget = e?.nativeEvent?.target;
  const touchTargetTag = rawTarget == null ? null : Number(rawTarget);
  if (touchTargetTag == null || Number.isNaN(touchTargetTag)) {
    return false;
  }

  // HostInstance 类型对外不公开，用 unknown 桥接；findNodeHandle 接受 number | Component | HostComponent
  const activeInputTag = findNodeHandle(
    activeInput as unknown as React.Component<
      Record<string, unknown>,
      Record<string, unknown>
    >,
  );
  return activeInputTag === touchTargetTag;
}

/**
 * 一站式便捷封装：如果触摸不是落在当前 focus 的输入框自身，就 blur 当前 focus 的 input。
 * 供 Root/AppDrawer 的 onStartShouldSetResponderCapture 直接调用。
 *
 * 优先级（短路）：
 *  1. 全局 touch-to-blur 被禁用（`usePreventGlobalTouchBlur` / `setGlobalTouchBlurDisabled`）→ 直接返回，不 blur
 *  2. 触摸落在当前 focus 的 input 自身上 → 不 blur（保留长按选区等原生手势）
 *  3. 其它情况 → blur 当前 focus 的 input
 *
 * @param e RN 触摸事件（可选）
 * @returns 始终 false（不接管 responder，让事件继续分发）
 */
export function blurActiveInputUnlessTouchOnIt(
  e: TouchEventLike | undefined,
): boolean {
  if (isGlobalTouchBlurDisabled()) {
    return false;
  }
  if (isTouchOnActiveInput(e)) {
    return false;
  }
  const activeInput = TextInput.State.currentlyFocusedInput();
  if (activeInput) {
    activeInput.blur();
  }
  return false;
}
