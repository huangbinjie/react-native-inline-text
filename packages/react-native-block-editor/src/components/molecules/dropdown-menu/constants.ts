/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的模块级布局与渲染常量（水平留白 / 图标槽宽 / 浮层间距 / 垂直留白），
 *              从 DropdownMenu.tsx 拆出，行为不变。
 */

/** 菜单左右留白：同时用作 item 的水平内边距与浮层贴边距离 */
export const HORIZONTAL_MARGIN = 16;

/** 图标槽宽度：列表内任一 item 带 icon 时统一占位，保证各 item 标题左对齐 */
export const ICON_SLOT_WIDTH = 20;

/** 浮层与触发按钮之间的间距 */
export const DROPDOWN_GAP = 8;

/** 浮层与屏幕可用区上下边缘之间保留的最小留白 */
export const VERTICAL_MARGIN = 16;

/**
 * 浮层内容最大高度（pt）：菜单内容超过该级别才出现滚动条（2026-10-27 用户口径
 * 「设置一个合适的 max，达到一定级别的长度才显示滚动条」）。取值依据：当前全仓最大
 * 菜单 = Post Tools 全量菜单（12 项 × 36 + 5 分割线 × 17 + 容器 padding 16 ≈ 533pt），
 * 560 再留一档余量（≈ 15 行 item）。最终高度 = min(本值, 触发侧可用空间)——空间小于
 * 上限时以可用空间为准（物理放不下才滚动），禁止再按设备/半屏钳制。
 */
export const DROPDOWN_MAX_HEIGHT = 560;

/** 简单单行菜单少于 30 项时直接渲染；达到阈值启用虚拟化，复杂行可由调用方提前启用。 */
export const SIMPLE_MENU_VIRTUALIZATION_THRESHOLD = 30;

/** 接口等待 spinner 直径：对齐 web MenuItem 行尾 16px CircularProgress */
export const LOADING_SPINNER_SIZE = 16;

/**
 * 接口等待 spinner 槽位边长：固定 20×20（= 行内容高 20 / 行高 36 的既定口径）。
 * spinner 比槽小、槽尺寸恒定，loading 开始/结束行高不变，菜单不抖动。
 * 禁止用 Loading size="small"：Paper 自绘实现 small 实际渲染 24×24，会把行撑到 40。
 */
export const LOADING_SLOT_SIZE = 20;

/** drawer action row height when callers can guarantee every row is one-line and fixed-height */
export const DROPDOWN_DRAWER_ITEM_HEIGHT = 48;
