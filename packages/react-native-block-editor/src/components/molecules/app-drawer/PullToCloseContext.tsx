/**
 * @author zhengzhu
 * @date 2026-09-11
 * @description AppDrawer 下拉关闭（pull-to-close）的滚动仲裁接线 context。
 *   StackDrawer 模式下子屏经 StackScreenContainer 自管 ScrollView，AppDrawer 的
 *   onScroll worklet（写 scrollY SharedValue）与 simultaneousWith 保活关系必须延伸到
 *   子屏滚动容器：否则 scrollY 恒 0，下拉 pan 激活条件退化为「任意下移即接管」，与原生
 *   滚动的竞赛中 RNGH pan（1-2px 即激活）几乎必赢原生滚动（~10pt 才 begin），表现为
 *   「子屏滚动中第一次下滑被吞、抽屉微拉回弹」。接线后恢复「滚到顶才接管」+ 滚动中
 *   到顶可即时接管。
 *
 *   Provider 必须挂在 AppDrawer 的 <Portal> 内部：paper Portal 把 children 交给
 *   PortalManager 重渲染，Portal 之外的 Provider 不可达（同 Form context 约束）。
 *
 *   消费方不要复用本 context 里的 pullGesture 去挂自己的 GestureDetector——RNGH v3
 *   禁止同一 gesture 实例同时挂多个 detector（useDetectorAttachmentGuard，DEV 下
 *   throw；Stack 多屏并存时必触发）。正确做法：自建 useNativeGesture 并以
 *   simultaneousWith: [pullGesture] 单向引用——native 侧 shouldRecognizeSimultaneously
 *   双向查询关系，单向声明即生效；tag 在 hook 创建时分配，先建关系后挂载是安全的。
 */
import { createContext, useContext } from 'react';
import type { usePanGesture } from 'react-native-gesture-handler';
import type { useAnimatedScrollHandler } from 'react-native-reanimated';

export interface PullToCloseWiring {
  /** AppDrawer 的 onScroll worklet（UI 线程写 scrollY SV）；引用稳定，可直接注入子屏 Animated.ScrollView */
  scrollHandler: ReturnType<typeof useAnimatedScrollHandler>;
  /** AppDrawer 下拉 pan 手势对象；仅供子屏自建 native gesture 的 simultaneousWith 引用 */
  pullGesture: ReturnType<typeof usePanGesture>;
  /** 当前抽屉下拉关闭是否启用（pullToCloseEnabled 门控；false 时消费方不注入仲裁 props） */
  enabled: boolean;
  /** 子屏新挂载（push 进入/抽屉重开）时重置抽屉侧 scrollY：新屏 offset 恒 0，陈值会让「到顶判定」失效 */
  resetScroll: () => void;
}

export const PullToCloseContext = createContext<PullToCloseWiring | null>(null);

/** 拉取下拉关闭接线（无 AppDrawer 祖先时为 null，消费方不接线保持现状） */
export function usePullToCloseWiring(): PullToCloseWiring | null {
  return useContext(PullToCloseContext);
}
