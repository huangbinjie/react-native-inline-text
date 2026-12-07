/**
 * @author zhengzhu
 * @date 2026-11-02
 * @description Stack 子屏内容门控：本路由入场完成 AND 外层抽屉/屏幕 ready。
 *
 * 必须挂在 Portal 内、当前 Stack.Screen 的 NavigationContext 下（不能放在 Navigator
 * 外，那里没有本路由 transitionEnd）。复用 ScreenFrame 的 useContentReady：包括
 * transitionStart/end 与晚挂载兜底，不另猜动画时长或增加 timer。
 *
 * 本 Provider 只下发信号，不条件卸载 children。controller/query/Form/输入/RTE 编辑器
 * 始终常驻；消费方只用 useScreenContentReady 门控只读重区或列表 data。已入场屏幕
 * push 后保留 ready，pop 回来不重新卸载表单；重新打开抽屉仍由外层 gate + 方案 B 管理。
 */
import type { ReactNode } from 'react';

import {
  ScreenContentReadyContext,
  useContentReady,
  useScreenContentReady,
} from "../../../templates/screen-frame/useContentReady";

export function StackScreenContentReadyProvider({
  children,
}: {
  children: ReactNode;
}) {
  const parentReady = useScreenContentReady();
  const transitionReady = useContentReady();
  return (
    <ScreenContentReadyContext.Provider value={parentReady && transitionReady}>
      {children}
    </ScreenContentReadyContext.Provider>
  );
}
