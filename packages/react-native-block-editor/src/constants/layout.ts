import { sizes } from "../themes/appTheme";

/** iPad 内容最大宽度（横屏封顶），来源：Figma 断点表 */
export const IPAD_CONTENT_MAX_WIDTH = 972;
/** iPad 基础水平 inset（竖屏固定 / 横屏最小），来源：Figma 断点表 */
export const IPAD_CONTENT_INSET = 64;
/** 屏幕级横向边距基准（iPhone / 非 iPad），由 ScreenContainer 启用 enableHorizontalPadding 时统一提供 */
export const SCREEN_HORIZONTAL_PADDING = 16;
/** Home 单商品大卡的金额键盘与数量快捷键高度（pt）。 */
export const HOME_LARGE_KEY_HEIGHT = 70;
/** iPad 居中弹窗（modal）宽度占页面内容宽度的比例 */
export const IPAD_MODAL_WIDTH_RATIO = 0.8;
/**
 * 提示/确认类居中弹窗统一固定宽度（px）。消费方：
 * - ConfirmDrawer / showConfirmDrawer 系列（函数式提示抽屉）
 * - DateTimeField 时间/日期选择弹窗的 iPad 居中形态
 * - AlertDialog（磨砂玻璃普通弹窗）
 * - ConfirmModal（Paper 白底确认框）
 *
 * 规格：iPad 横竖屏统一 400（不再随设备走 IPAD_MODAL_WIDTH_RATIO 比例，最窄 iPad mini
 * 竖屏内容区也有约 493）；iPad 上提示/确认类弹窗不再随设备漂移。仅 modal/居中形态生效
 * ——iPhone 贴底形态完全忽略宽度（DrawerShell 只在 `modal &&` 分支应用），调用方显式
 * 传 width 时仍以调用方为准。AppModal / Snackbar 等其余浮层仍走内容区×0.8，不在本口径。
 */
export const CONFIRM_DRAWER_MODAL_WIDTH = 400;

/**
 * iPad 水平 inset（px），按屏宽断点：
 * - 竖屏：固定 64
 * - 横屏：max(64, (screenWidth - 972) / 2)，即 ≤1080 时 64，1133→80.5，1194→111，1366→197
 *
 * 非 iPad 由调用方判断（此函数只算数值）。消费方：useScreenHorizontalPadding（模块级预计算，统一断点来源）。
 */
export const computeIpadInset = (
  screenWidth: number,
  isLandscape: boolean,
): number =>
  isLandscape
    ? Math.max(IPAD_CONTENT_INSET, (screenWidth - IPAD_CONTENT_MAX_WIDTH) / 2)
    : IPAD_CONTENT_INSET;

/** 主菜单（MenuDrawer）最大宽度（px），iPad 大屏上限制侧边菜单不过宽（drawerPosition=right，贴右 375 宽） */
export const MENU_MAX_WIDTH = 375;

/**
 * 浮层（抽屉 / 居中弹窗）开关动画时长（ms）。
 * AppDrawer 的 Reanimated 动画实际时长；AppModal（Paper Modal）无关闭完成回调时，
 * 用此时长作为「关闭动画结束」的兜底延时（如 onClosed 事件）。
 */
export const OVERLAY_ANIMATION_DURATION = 350;

/**
 * 屏幕内容底部留白（Event Landing 末行之下到屏幕/吸底 footer 之间的距离）——**所有 tab 一致**。
 *
 * ⚠️ 必须落在宿主 `contentContainerStyle`（作用于**全部行之后**），不能挂在头部容器上：
 * 行上提到 `data` 之后，头部只是 `ListHeaderComponent`（行在它之后），挂在那里会变成
 * 「头部 ↔ 首行」的间距、而**末行贴底**（Attendees 曾如此）；对 Tickets 这类头部末块是
 * 按钮行的 tab，它还会与 header→首行间距叠加成大空隙。
 *
 * 取值：`sizes.xxl`（40）——原 EVENT 的 `eventTabContentPadding.paddingBottom` 设计值，
 * 现扩为全 tab 统一（此前 SALES / CO-HOSTS 为 0，末行贴底）。
 *
 * 「撑满 tab 之下可用视口」的布局计算同源消费本值（PostEmptyState 空态垂直居中：
 * minHeight = 窗口高 − header − tab 栏 − 本值，保证内容总高恰好贴合视口、不产生多余滚动量）。
 */
export const CONTENT_BOTTOM_PADDING = sizes.xxl;
