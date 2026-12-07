/**
 * @author zhengzhu
 * @date 2026-09-16
 * @description ScreenContainer 内置 footer 注入原子组。
 * 深层列表组件（Co-hosts / Attendees / Sales 分页视图）经 `useScreenFooter` 向当前屏幕的
 * ScreenContainer footer 注入 UI（分页 + 操作按钮），无需逐 tab 扩展 Context。
 * 通过 jotai-scope ScopeProvider 在每个 ScreenContainer 实例内隔离（对齐 REFRESH_SCOPE_ATOMS）。
 *
 * 两条契约都是**默认行为**，消费方不必自己维护：
 * 1. 卸载清理 —— `useScreenFooter` 在组件卸载时自动收回自己写入的 footer。
 * 2. 单 owner —— 屏幕只有一处 footer 位，同一时刻只允许一个注入者；并发注入视为错误
 *    （dev 下报错暴露）。互斥视图间「交接」是允许的（后者接管）。
 *
 * 注意：`screenScrollToTopAtom` 用对象包装回调（而非直接存函数）。jotai 的 set 会把函数参数
 * 当作 updater 执行，jotai-scope 的 useHydrateAtoms 初始化时对函数初始值走 updater 路径会因
 * scoped store 缺 buildingBlock 崩溃；对象值走普通 set 路径，安全。
 */
import { useMemoizedFn } from 'ahooks';
import { atom, useAtomValue, useSetAtom } from 'jotai';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

/** 当前屏幕 footer 内容（undefined/null = 隐藏；ScreenContainer 渲染到 AppFooter 吸底） */
export const screenFooterAtom = atom<ReactNode | undefined>(undefined);

/**
 * 当前 footer 的 owner（注入者稳定 id；null = 无人注入）。
 * 屏幕只有一个 footer 位，因此同一时刻至多一个 owner；用于把「并发注入」当错误暴露。
 */
export const screenFooterOwnerAtom = atom<string | null>(null);

/** 当前屏幕 ScrollView 的「滚动回顶」命令式回调句柄（分页视图切页时调用） */
export interface ScreenScrollToTop {
  scrollToTop: () => void;
}
export const screenScrollToTopAtom = atom<ScreenScrollToTop | null>(null);

/**
 * ScopeProvider 隔离的 atom + 初始值（元组形式注入初始值，对齐 REFRESH_SCOPE_ATOMS 模式，
 * 避免 jotai-scope scoped store 对纯 atom 首次读取触发 lazy-init promise 崩溃）。
 */
export const SCREEN_FOOTER_SCOPE_ATOMS = [
  [screenFooterAtom, undefined],
  [screenFooterOwnerAtom, null],
  [screenScrollToTopAtom, null],
] as const;

/**
 * 在当前 ScreenContainer 实例内注入/读取 footer 的能力。
 * 必须在 ScreenContainer 的 ScopeProvider 内调用（其 children 天然满足），
 * 命中当前屏幕实例，多屏幕互不干扰。
 *
 * `setFooter(content)`：声明「当前该显示什么」。
 * - 传内容：成为当前 footer 的 owner（后者接管，互斥视图交接无需额外处理）。
 * - 传 null：表示本视图不再提供 footer（内容语义）。
 * **卸载不用管**：hook 会收回自己写入的节点，消费方不要写 `return () => setFooter(null)`。
 *
 * 收回/释放都「比对后再动」：仅当 atom 中仍是本组件写入的节点、owner 仍是自己时才清空，
 * 因此上层组件卸载不会误清下层组件刚写入的内容（Attendees 退出 GUESTS 视图时 GuestsPane
 * 的 footer 由此保住）。只读 `scrollToTop`、从不写 footer 的消费方不做任何清理。
 *
 * 单 owner：同一时刻两个组件都写入非 null footer 属**错误**（屏幕只有一个 footer 位），
 * dev 下 `console.error` 报错；生产环境按「后者接管」继续，不崩。
 *
 * `scrollToTop`：稳定引用，触发当前屏幕 ScrollView 回顶（ScreenContainer 尚未注册时安全 no-op）。
 */
export function useScreenFooter() {
  const setFooterAtom = useSetAtom(screenFooterAtom);
  const setOwnerAtom = useSetAtom(screenFooterOwnerAtom);
  const scrollToTopHandle = useAtomValue(screenScrollToTopAtom);

  // 本 hook 实例的稳定身份，用于判定「atom/owner 是否仍归我」
  const ownerId = useId();
  // 本组件最近一次写入的节点，作为「是否该由我收回」的凭据
  const writtenRef = useRef<ReactNode | null>(null);

  const release = useMemoizedFn((written: ReactNode) => {
    setFooterAtom(prev => (prev === written ? null : prev));
    setOwnerAtom(prev => (prev === ownerId ? null : prev));
  });

  const setFooter = useMemoizedFn((content: ReactNode | null) => {
    const previous = writtenRef.current;
    writtenRef.current = content;

    if (content == null) {
      // 放弃：仅当内容仍是我写的才清空（已被他人接管则原样保留）
      if (previous != null) {
        release(previous);
      }
      return;
    }

    setFooterAtom(content);
    // updater 同步读取当前 owner：同一 commit 内第二个注入者能读到前一个的写入
    setOwnerAtom(prev => {
      if (__DEV__ && prev !== null && prev !== ownerId) {
        console.error(
          '[useScreenFooter] 检测到同一屏幕有多个 footer 注入者：屏幕只有一个 footer 位，' +
            '同一时刻只应有一个组件注入。请让并发方之一改为不注入（或经回调上报给 owner 统一渲染）。',
        );
      }
      return ownerId;
    });
  });

  useEffect(
    () => () => {
      const written = writtenRef.current;
      if (written == null) {
        return;
      }
      release(written);
    },
    [ownerId, release],
  );

  const scrollToTop = useMemoizedFn(() => {
    scrollToTopHandle?.scrollToTop();
  });
  return { setFooter, scrollToTop };
}
