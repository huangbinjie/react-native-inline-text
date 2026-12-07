/**
 * @author zhengzhu
 * @date 2026-10-26
 * @description 浮层宿主表面（overlay surface）窗口矩形测量句柄 Context——「浮层跟随宿主、
 *              不溢出宿主容器」默认特性的共享基础设施。DropdownMenu / AppTooltip 等浮层
 *              组件把跟随宿主作为**组件内默认行为**（调用方零配置），宿主容器一行接入。
 *
 *              背景（同类问题反复出现后收口为默认特性）：浮层组件经 paper Portal 渲染到
 *              PortalHost、脱离宿主渲染树，按整窗坐标定位——在抽屉 / 居中弹窗（iPad 80% 宽）
 *              等窄宿主内会横向溢出到宿主外（2026-10-26 用户反馈「抽屉中的下拉弹窗尽量不要
 *              溢出到弹窗外部」「封装到组件内默认特性，确保以后不出现类似问题」）。本 Context
 *              把「最近浮层宿主」的表面测量 ref 下发给浮层：浮层展开时 `measureInWindow`
 *              量宿主表面窗口矩形，定位基准从整窗换成宿主，横向钳制在宿主边界内（垂直空间
 *              不够在宿主内滚动，不硬撑出宿主）。
 *
 *              ⚠️ 结构性约束：children 经 paper Portal 在 PortalHost 处重渲染，Provider
 *              必须挂在宿主自己的 Portal **内部**，Portal 外的 Provider 对浮层不可达
 *              （同 SCREEN_FOOTER_SCOPE_ATOMS / PullToCloseContext 的作用域约束）。
 *
 *              两端接入口径（均为默认特性，勿在业务调用方手工补）：
 *              - **宿主**（承载自由内容的 Portal 浮层容器：DrawerShell / AppModal /
 *                ConfirmModal / FullScreenDrawer）：`useRef` 建表面测量 ref + `useMemo`
 *                包 `{ surfaceRef }`（`react-hooks/refs` 规则不允许自定义 hook 返回的
 *                ref 在渲染期传递，宿主须就地声明），ref 挂到宿主表面 View
 *                （`collapsable={false}`，测量 ref 需要真实 native 节点），Provider 包住
 *                Portal 内 children。纯确认弹窗（AlertDialog 等固定插槽、
 *                不承载浮层内容）不接。
 *              - **浮层**（Portal 渲染、按窗口定位的菜单/气泡：DropdownMenu / AppTooltip）：
 *                `useOverlaySurfaceRef()` 取句柄，展开时量矩形并按宿主钳制；返回 null
 *                （不在宿主内）按整窗定位、行为不变。嵌套宿主取最近 Provider（Context 天然
 *                语义）。新增浮层组件照此接入，禁止再按整窗硬编码定位。
 *
 *              位置说明：放在 atoms 层（而非 molecules/app-drawer）是层级约束——AppTooltip
 *              等 atoms 浮层禁止 import molecules，Context 必须在 atoms 才能被全层级消费。
 *              契约测试：AppDrawer.test.tsx（抽屉下发）、AppModal.test.tsx / ConfirmModal
 *              .test.tsx（弹窗下发）、AppTooltip.test.tsx（气泡钳制）、DropdownMenu.test
 *              .tsx（菜单钳制）。
 */
import { type RefObject, createContext, useContext } from 'react';
import type { ViewInstance } from 'react-native';

export interface OverlaySurfaceContextValue {
  /**
   * 宿主表面视图引用（宿主绑定）：浮层展开时 `measureInWindow` 量窗口矩形。
   * ref 由宿主恒定持有、挂载后指向表面视图；宿主未挂载时 current 为 null，
   * 浮层按整窗定位。
   */
  surfaceRef: RefObject<ViewInstance | null>;
}

const OverlaySurfaceContext = createContext<OverlaySurfaceContextValue | null>(
  null,
);

export { OverlaySurfaceContext };

/**
 * 浮层侧取最近宿主表面测量句柄。不在任何宿主内（或宿主未挂载完成）返回 null——
 * 浮层按整窗定位，行为与未接入时一致。
 */
export function useOverlaySurfaceRef(): RefObject<ViewInstance | null> | null {
  return useContext(OverlaySurfaceContext)?.surfaceRef ?? null;
}
