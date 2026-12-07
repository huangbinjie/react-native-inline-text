/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 样式表（浮层容器 / 滚动区 / item 行 / 图标槽 / 标题 / 分割线），
 *              从 DropdownMenu.tsx 拆出，行为不变。
 */
import { StyleSheet } from 'react-native';

import { colors, elevationWithLevels } from "../../../themes/appTheme";
import { text } from "../../../themes/designTheme";

import { ICON_SLOT_WIDTH, LOADING_SLOT_SIZE } from './constants';

export const dropdownMenuStyles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
  },
  dropdown: {
    zIndex: 10001,
    borderRadius: 8, // 对齐设计稿 cornerRadius 8
    backgroundColor: colors.white.a100,
    minWidth: 120,
    // 对齐设计稿 paddingTop/Bottom 8：弹出层上下边距 8。
    // ⚠️ 不设 paddingHorizontal（2026-11-09 用户口径「滚动条贴容器最右缘」）：滚动指示条
    // 画在滚动容器自身 frame 的边缘，容器上的水平 padding 会把 ScrollView frame 从浮层
    // 边缘内缩 → 指示条只包裹内容区。与 ScreenContainer / DrawerBody / StackScreenContainer
    // 「滚动容器 = 根容器通栏、水平留白走 contentContainerStyle（滚动条贴边）」规范同源；
    // 水平留白 8 由 scrollContent 提供（视觉不变：8 + 行 padding 8 = 内容距边 16）。
    paddingVertical: 8,
    ...elevationWithLevels.level3,
  },
  scrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  horizontalScrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  measureLayer: {
    // ⚠️ Portal 级内容测量层（自动宽度浮层的宽度真源）：ScrollView 是 overflow scroll
    // 容器，Yoga 不向上传播 intrinsic 宽（CSS §4.5 scroll 容器 auto-min = 0），浮层
    // 无法靠子内容自动撑开——真机实证：长标题面板恒塌 minWidth 120 地板截断，改
    // copyWrapper 样式（禁 flexBasis 0）无效。改为与浮层同级的普通流隐藏节点实测内容宽，
    // 主组件 clamp 后显式下发 width。alignSelf flex-start 是内容收缩的关键（默认
    // stretch 会拉伸到宿主宽、量出的就不是内容宽）。
    alignSelf: 'flex-start',
    // 与 scrollContent 的水平留白同口径（8）：量出的内容宽含浮层水平留白，主组件
    // clamp 后下发的 width 才容得下完整行内容（浮层容器自身已无水平 padding）
    paddingHorizontal: 8,
    opacity: 0,
  },
  scrollContent: {
    flexGrow: 0,
    // 水平留白 8 在滚动内容内（原在 dropdown 容器上，2026-11-09 挪入）：ScrollView 通栏
    // 到浮层边缘 → 滚动指示条贴浮层最右缘（用户口径）；上下边距仍由 dropdown
    // paddingVertical 提供（对齐设计稿 paddingTop/Bottom 8），此处不叠加避免双倍内边距
    paddingHorizontal: 8,
  },
  drawerEdgeSlot: {
    paddingVertical: 8,
  },
  drawerSubHeader: {
    // drawer 模式 header（搜索框等）吸顶行：水平 20 与 drawer 行（drawerItemPressable）
    // 对齐，顶部 8 呼吸；搜索框与列表的间距由 AppDrawer body 顶部 padding（有 header
    // 时 sizes.md）提供，此处不再叠 paddingBottom。背景继承 AppDrawer subHeader 白底。
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  staticItem: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  drawerStaticItem: {
    paddingHorizontal: 0,
  },
  itemPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // 对齐 Pear Design Lib Dropdown menu：item 高 36（padding 8×2 + 内容 20），
    // 浮层水平 padding 8 + 行水平 padding 8 = 内容距边 16。minHeight 保证单行态精确 36，
    // 即使文字 lineHeight 19.6 也不缩水；description/custom 态可自然撑高
    minHeight: 36,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  itemPressableCustom: {
    alignItems: 'stretch',
    // 与普通 item 统一 paddingVertical 8（对齐设计稿 item 上下边距 8）
    paddingVertical: 8,
  },
  itemPressableWithDescription: {
    alignItems: 'flex-start',
    // 与普通 item 统一 paddingVertical 8（对齐设计稿 item 上下边距 8）；
    // description 行自然撑高 item，不改变上下边距
    paddingVertical: 8,
  },
  drawerItemPressable: {
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  customContentWrapper: {
    // 同 copyWrapper：flexBasis 0 会让自动宽度浮层测不出自定义内容宽（塌到 minWidth
    // 地板）；basis auto + grow/shrink 兼得 intrinsic 撑开与定宽面板下的等价填充
    flexGrow: 1,
    flexShrink: 1,
  },
  iconSlot: {
    width: ICON_SLOT_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  copyWrapper: {
    // ⚠️ 禁止改回 `flex: 1`（flexBasis: 0）：浮层面板是 Portal 里自动宽度的绝对定位
    // 容器（只锚 left/right + maxWidth，宽度靠内容 intrinsic 撑大），Yoga 做 intrinsic
    // 测量时子项按 flexBasis 求和——basis 0 让标题列贡献 0 宽，面板塌到 minWidth 120
    // 地板，长标题（View analytics 等）只剩 ~60pt 被截断（短项碰巧放得下 → 历史上
    // 「经常但不必现」，各调用方被迫逐个补 width/minWidth）。flexBasis auto（不写
    // flexBasis）让 intrinsic 按内容 max-content 撑开；定宽面板（fullWidth /
    // matchTriggerWidth / 显式 width）下作为唯一增长子项，最终布局与 flex:1 等价，
    // flexShrink 1 保留收缩截断能力（2026-11-05 Tracking links ⋯ 菜单根因收口）
    flexGrow: 1,
    flexShrink: 1,
    overflow: 'hidden',
  },
  itemTitle: {
    // 对齐 Pear Design Lib Dropdown menu：Inter Medium 500 / 14px / lineHeight 19.6(1.4)
    color: text.title,
    fontSize: 14,
    fontWeight: '500',
  },
  itemTitleSelected: {
    // 选中行标题加粗（2026-11-06 用户口径「文案有粗细之分」）：未选中保持
    // itemTitle 的 500；选中态表达 = 行首 icon + 加粗，不铺整行底色、不改 trigger
    fontWeight: '700',
  },
  dangerTitle: {
    color: colors.red[700],
  },
  disabledItem: {
    opacity: 0.5,
  },
  itemDescription: {
    fontSize: 14,
  },
  trailingSlot: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: 20,
    minWidth: 20,
  },
  loadingTrailing: {
    // 接口等待 spinner 槽位固定 20×20（trailingSlot 的 min 口径在此转为定值）：
    // spinner 16×16 居中内缩，loading 开始/结束行高恒 36，菜单不抖动（见 constants）
    width: LOADING_SLOT_SIZE,
    height: LOADING_SLOT_SIZE,
  },
  divider: {
    // 对齐 Pear Design Lib Dropdown menu：分割线通栏（与容器同宽，无左右 margin）、
    // 高 1；上下各 8 边距（marginVertical 8），与 item 的 paddingVertical 8 叠加后
    // 线到两侧内容的间距一致（16）。颜色用 AppDivider 默认色，不覆盖。
    marginVertical: 8,
  },
  drawerDivider: {
    marginHorizontal: 20,
  },
});
