/**
 * @author zhengzhu
 * @date 2026-10-19
 * @description footer「宽布局（恒单行左右）」判定，FooterSlots 与 FooterPaginationAction 的单一来源。
 *
 * 规则（响应式三档 small/medium/large，按**当前渲染宽度**判定，适配 iPhone Duo 折叠/展开；
 * 断点见 `@/constants/responsive`）：
 * - **large**（width ≥ 1133，iPad mini 横屏及更大的 iPad 横屏）→ 恒单行左右
 *   （分页 inlineMeta、按钮居右）。
 * - **medium**（467–1132，Duo 展开 / iPad 纵屏 / 部分横屏分屏）→ 恒单行左右；
 *   **唯一例外** = 抽屉宿主显式 opt-in（`stackOnIpadPortrait`，历史 prop 名保留）+
 *   `vertical`（有分页）→ 与 small 同走上下堆叠——抽屉可用宽度不够放单行；
 *   **屏幕** footer 不受影响、恒单行（用户反馈 2026-10-19：仅「抽屉 × 中档宽度」的
 *   「分页 + 按钮」footer 双行）。
 * - **small**（width ≤ 466，普通 iPhone / Duo 折叠 / iPad 窄窗口）→ 宽布局恒 false
 *   （窄布局，`vertical` 语义照旧）。
 *
 * 档位来源 `useResponsiveState`（`useWindowDimensions` 渲染宽度，旋转 / 分屏 / 折叠展开实时
 * 重判），与设备类型（iPhone / iPad）解耦；「抽屉」维度由消费方经 props 显式表达
 * （AppFooter 契约：屏幕与抽屉的差异不用隐式分歧），当前 opt-in 消费方 =
 * AddProductsDrawer / AvailableGuestsDrawer。
 * 历史口径「iPad 恒单行」→「iPad 宽窗口 tier ≥ regular」→「iPad 全部纵屏」→ 现行宽度三档，
 * 漂移多次，故收口本 hook（FooterSlots 与 FooterPaginationAction 禁止各自重算）。
 */
import { RESPONSIVE_TIER } from "../../../constants/responsive";
import { useResponsiveState } from "../../../hooks/device/useResponsiveState";

export function useFooterWideLayout(
  vertical: boolean,
  stackOnIpadPortrait = false,
): boolean {
  const { tier } = useResponsiveState();

  if (tier === RESPONSIVE_TIER.LARGE) return true; // 大档（iPad 横屏级宽度）：恒单行
  if (tier === RESPONSIVE_TIER.SMALL) return false; // 小档（iPhone / Duo 折叠 / 窄窗口）：恒窄布局
  // medium（Duo 展开 / iPad 纵屏）：默认单行；仅抽屉 opt-in + 有分页（vertical）时堆叠
  return !vertical || !stackOnIpadPortrait;
}
