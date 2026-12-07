import {
  overlayModalWidthAtom,
  useResponsiveStoreValue,
} from './responsiveStore';

/**
 * 宽屏（渲染宽度 medium+：Duo 展开 / iPad）居中弹窗宽度 = 内容区宽度 × IPAD_MODAL_WIDTH_RATIO；
 * small（iPhone / Duo 折叠 / 窄窗口）返回 undefined（弹窗满宽）。随渲染宽度动态判定，
 * 与设备类型解耦（历史名保留 useIpadOverlayModalWidth，语义已扩展到所有 medium+ 宽度）。
 * 计算时机由统一引擎 `./responsiveStore` 收口（`overlayModalWidthAtom` 派生自
 * 宽度 + 档位 + 边距）：渲染期零计算，数值变化才通知消费方。
 * 内容区宽度 = screenWidth - padding*2（复用统一断点边距）。
 * 提示/确认类弹窗（ConfirmDrawer / DateTimeField / AlertDialog / ConfirmModal）已统一
 * 走 CONFIRM_DRAWER_MODAL_WIDTH 固定宽，不再消费本 hook；余下消费方：
 * AppDrawer modal / AppModal / Snackbar / ManageMediaContent（网格容器）/
 * DateRangePicker（仅作浮层宽度上限钳制）。
 */
export const useIpadOverlayModalWidth = (): number | undefined =>
  useResponsiveStoreValue(overlayModalWidthAtom);
