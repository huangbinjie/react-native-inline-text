/**
 * @author zhengzhu
 * @date 2026-10-26
 * @description DropdownMenu 菜单项按压处理（自 DropdownMenu.tsx 拆出，行为不变）：同步动作
 *              立即关闭菜单、返回 Promise 的动作 loading 等待 settle 后才关闭。
 *
 *              ## 接口类菜单项的 loading 等待（2026-10-26，对齐 web）
 *              web 真源：@bosinc/shared MenuDropdownListItem（`result = onClick()`，
 *              `isPromiseLike(result)` 则 `await result` 后才 `onClose()`）+ MenuItem
 *              （等待期该项 `disabled || loading`、行尾渲染 16px CircularProgress）。
 *              消费示范：katana-web PostCardMoreActionCTA（Post ⋯ 菜单）——Show post
 *              这类直接调接口的 async onClick，菜单保持打开转圈、接口 settle 后才关闭；
 *              Publish/Unpublish 等同步开确认抽屉的动作则立即关闭。
 *              本组件同语义：item.onPress / onItemPress 返回 Promise → 本项进入 loading
 *              （MenuItem trailing 位 spinner、禁点），其余项防重入，await settle 后关闭；
 *              同步动作立即关闭（历史行为不变）。重复触摸由底层 AppPressable 按一次手势收敛，
 *              本 hook 不使用时间窗或防抖吞掉合法的快速点击。
 *              ⚠️ loading 项按 id/index 键匹配（getMenuItemKey 同源），**不能按对象引用**：
 *              真实调用方（如 PostActionBar → buildPostToolsMenuItems）每次渲染重建 items，
 *              await 期间业务 re-render 会整组换引用——引用匹配会让 spinner/禁用在第一帧
 *              后闪灭（2026-10-26 真机反馈「看不到禁用+加载动画」，即为引用失配）。
 */
import { useMemoizedFn } from 'ahooks';
import { isFunction } from 'es-toolkit';
import { useEffect, useRef, useState } from 'react';

import { getMenuItemKey } from './itemModel';
import type { DropdownMenuActionItem, DropdownMenuItem } from './types';

/**
 * thenable 判定（对齐 @bosinc/shared utils/function 的 isPromiseLike）：
 * 决定菜单项点击走「立即关闭」还是「loading 等待后关闭」。
 */
const isPromiseLike = (result: unknown): result is Promise<void> =>
  !!result && isFunction((result as { then?: unknown }).then);

export interface UseMenuItemPressParams {
  /** 菜单项列表（getMenuItemKey 的行号兜底来源） */
  items?: (DropdownMenuItem | null)[];
  /** 默认点击回调：item 未传 onPress 时使用（Promise 语义同 DropdownMenuActionItem.onPress） */
  onItemPress?: (item: DropdownMenuActionItem) => void | Promise<void>;
  /** 关闭菜单（受控/非受控由调用方收敛） */
  closeMenu: () => void;
  /** 菜单是否展开；关闭即结束本次同步动作事务，重开允许下一次动作 */
  menuVisible?: boolean;
  /** 键盘优先收起：返回 true 表示本次触摸已被消费，应中止按压流程 */
  dismissKeyboardIfNeeded: () => boolean;
}

/**
 * 菜单项按压：返回 loadingKey（接口等待中的菜单项键，命中行渲染 spinner 并禁点）与
 * handleItemPress（行点击入口）。loadingKey 消费方（DropdownPanel / MenuItem 渲染）与
 * 键匹配约定见文件头。
 */
export function useMenuItemPress({
  items,
  onItemPress,
  closeMenu,
  dismissKeyboardIfNeeded,
  menuVisible,
}: UseMenuItemPressParams) {
  /**
   * 接口等待中的菜单项（onPress 返回 Promise 的那一项）：本项渲染 spinner 并禁点、
   * 其余项防重入，settle 后关闭菜单。按 id/index 键匹配（getMenuItemKey 同一约定：
   * 列表静态、id/index 稳定）——调用方在等待期重建 items（新对象引用）也能对上，
   * 引用匹配会随业务 re-render 闪灭（历史故障见文件头）。
   */
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const syncActionHandledRef = useRef(false);

  useEffect(() => {
    if (menuVisible) {
      syncActionHandledRef.current = false;
    }
  }, [menuVisible]);

  const handleItemPress = useMemoizedFn(
    async (item: DropdownMenuActionItem) => {
      if (dismissKeyboardIfNeeded()) {
        return;
      }

      // 同一菜单展开事务只允许一个动作 owner：与菜单关闭生命周期绑定，不使用时间窗。
      // 这同时覆盖同步 close 动作、Promise loading 尚未完成的同帧重复派发。
      if (loadingKey || syncActionHandledRef.current) {
        return;
      }
      syncActionHandledRef.current = true;

      const result = item.onPress ? item.onPress(item) : onItemPress?.(item);

      // 同步动作：立即关闭（历史行为，对齐 web autoClose）
      if (!isPromiseLike(result)) {
        closeMenu();
        return;
      }

      // 接口动作：本项转圈（MenuItem 按 id/index 键匹配渲染 spinner 并禁点），settle 后才
      // 关闭（对齐 web MenuDropdownListItem：await onClick() 后才 onClose）。键取按下帧的
      // 行号兜底（列表静态 index 稳定），items 等待期被重建也不失配。
      setLoadingKey(String(getMenuItemKey(item, items?.indexOf(item) ?? -1)));
      try {
        await result;
      } catch {
        // 失败：停 loading、菜单保持打开可重试（对齐 web：await reject 不走 onClose）；
        // 错误提示由业务 handler 自担（web useApiWithErrorNotification 同位）
        syncActionHandledRef.current = false;
        setLoadingKey(null);
        return;
      }
      setLoadingKey(null);
      closeMenu();
    },
  );

  return { loadingKey, handleItemPress };
}
