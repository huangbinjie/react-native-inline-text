/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的公开类型（四种菜单项 / 菜单项联合 / Props）与内部几何
 *              TriggerRect，从 DropdownMenu.tsx 拆出，行为不变。
 */
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { SearchDrawerHeaderProps } from "../app-drawer/SearchDrawerHeader";

export interface DropdownMenuActionItem {
  kind?: 'item';
  title: ReactNode;
  description?: string;
  content?: React.ReactNode;
  /**
   * 动作回调。**返回 Promise 时菜单等待其 settle 才关闭**（对齐 web @bosinc/shared
   * MenuDropdownListItem：await onClick() 后才 onClose），等待期间本项显示加载动画
   * （trailing 位 spinner）并禁点，其余项防重入；返回 void（同步）则立即关闭。
   */
  onPress?: (item: DropdownMenuActionItem) => void | Promise<void>;
  disabled?: boolean;
  /** danger 项：标题红色（对齐 web type:'danger'） */
  tone?: 'danger';
  /** 左侧图标位。⚠️ 单选/勾选型菜单（filter 等）的选中勾统一放本位（前置），
   *  勿放 trailing——trailing 保留给次要元信息（数量/快捷键等）。 */
  icon?: React.ReactNode;
  /** 是否为当前项保留左侧图标位；默认跟随菜单的统一图标对齐策略。 */
  reserveIconSlot?: boolean;
  /** 标题右侧次要元信息（数量/快捷键等）；勾选型菜单的选中勾不放这里 */
  trailing?: React.ReactNode;
  id?: string;
  /**
   * 选中态（业务态直接表达）。展开时据它滚动定位到本行；不标记则回退
   * 「首个带 icon 的 action 项」这一历史约定（见 itemModel.findSelectedItemIndex）。
   */
  selected?: boolean;
  /** 测试用 testID：挂到菜单项可点击 AppPressable 上（可选） */
  testID?: string;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
}

export interface DropdownMenuItemHeader {
  kind: 'header';
  content: React.ReactNode;
  id?: string;
}

export interface DropdownMenuItemFooter {
  kind: 'footer';
  content: React.ReactNode;
  id?: string;
}

export interface DropdownMenuItemDivider {
  kind: 'divider';
  id?: string;
  style?: StyleProp<ViewStyle>;
}

export type DropdownMenuItem =
  | DropdownMenuActionItem
  | DropdownMenuItemHeader
  | DropdownMenuItemFooter
  | DropdownMenuItemDivider;

export interface DropdownMenuProps {
  /** 触发按钮的渲染函数，接收 onPress */
  trigger: (onPress: () => void, visible: boolean) => React.ReactNode;

  /** 菜单项列表，null 表示分割线 */
  items?: (DropdownMenuItem | null)[];

  /**
   * menu 模式 opt-in 真实窗口化（默认 false，保留静态 ScrollView 路径）。
   * items 逐条进入唯一 AppFlatList.data；轻 header / pinnedHeader 即时，data / footer
   * 等当前 usePopupAnimation enter 的真实 finished 回调放行。不改变 presentation / 定位。
   */
  virtualized?: boolean;

  /** 默认点击回调：item 未传 onPress 时使用（Promise 语义同 DropdownMenuActionItem.onPress） */
  onItemPress?: (item: DropdownMenuActionItem) => void | Promise<void>;

  /** 抽屉列表无候选项时的占位内容（不参与菜单项点击） */
  emptyComponent?: React.ReactNode;

  /** 自定义菜单内容样式 */
  contentStyle?: StyleProp<ViewStyle>;

  /** Content container style for a non-virtualized menu's vertical ScrollView. */
  scrollContentStyle?: StyleProp<ViewStyle>;

  /** Optional visual layer rendered behind menu rows (for example Liquid Glass). */
  panelBackground?: ReactNode;

  /** 自定义 trigger 容器样式 */
  containerStyle?: StyleProp<ViewStyle>;

  /** 菜单占满屏幕宽度，左右各留 16px 外边距 */
  fullWidth?: boolean;

  /** fullWidth 模式下的宽度上限（px）；浮层在受限宽度容器（如抽屉）内时传入，避免溢出宿主 */
  maxWidth?: number;

  /** 是否受控显示 */
  visible?: boolean;

  /** 显隐状态变更 */
  onVisibleChange?: (visible: boolean) => void;

  /** 是否禁用默认 trigger 点击包裹 */
  disableTriggerPress?: boolean;

  /** 由输入焦点控制的菜单可关闭背板，让外侧输入和滚动仍可交互。 */
  hideBackdrop?: boolean;

  /** 是否匹配 trigger 宽度 */
  matchTriggerWidth?: boolean;

  /** 菜单内容的最小横向画布宽度；超出视口时在菜单内横向滚动。 */
  horizontalContentMinWidth?: number;

  /** 显式指定菜单相对触发控件的锚边；省略时自适应宽度按控件位置选边，数值内容宽度默认 start。 */
  horizontalAlignment?: 'start' | 'end';

  /** 菜单方向。auto 会根据空间自动切换，top/bottom 固定方向 */
  placement?: 'auto' | 'top' | 'bottom';

  /**
   * trigger 位于 ScrollView `stickyHeaderIndices` 内时，由宿主屏幕传入它自己的滚动偏移 ref。
   *
   * Fabric iOS 下 sticky header 通过 transform 钉住，节点的 `measureInWindow` 仍返回
   * 未经 sticky 补偿的坐标（滚动后 y 随 contentOffset 变负，见 RN issue #51911），
   * Portal 整窗浮层直接用它就会越滚越偏离宿主。组件在测量回调里读取当前偏移还原
   * 视觉坐标。必须是**该列表自己的实例级 ref**（不用模块级全局单例：切屏/回顶后
   * 残留值会把浮层推到别处）。未传 = 不在 sticky header 内，不补偿。
   */
  stickyScrollOffsetRef?: { current: number };

  /** 进出动画的滑动距离（px），默认 8 */
  slideDistance?: number;

  /** 展示模式。drawer 使用底部抽屉承载选项 */
  presentation?: 'menu' | 'drawer';

  /** drawer 模式下的抽屉标题 */
  drawerTitle?: string;

  /**
   * drawer 高度：缺省保留虚拟滚动列表；显式 null 用普通 View 让固定菜单撑高（无需滚动）。
   * 数值/百分比仍使用虚拟列表。内容自适应模式仅用于有界菜单，不用于可增长候选。
   */
  drawerHeight?: number | `${number}%` | null;

  /** Opt-in searchable drawer. Query/selection remain caller-owned; generic header is unchanged. */
  drawerSearch?: Pick<
    SearchDrawerHeaderProps,
    'searchSlot' | 'actionSlot' | 'searchInfoSlot'
  >;

  /**
   * 固定有界菜单的布局缓存 key：在打开前实测内容并预留列表高度，避免自适应空壳展开后撑高。
   * 仅 drawerHeight 缺省时生效；文案/候选结构变化须换 key，颜色/选中态变化无需失效。
   * 不用于可增长/远程候选；屏宽、系统字号和安全区变化由组件自动失效。
   */
  drawerPremeasureKey?: string;

  /** drawer 模式下是否允许下滑关闭；不传时沿用 AppDrawer 默认行为 */
  drawerPullToClose?: boolean;

  /** drawer 行高固定时提供，避免选中项定位先按平均高度估算再跳到实测位置。 */
  fixedItemHeight?: number;

  /** 是否把键盘顶边当成菜单可用底边，默认 true */
  respectKeyboard?: boolean;

  /** 键盘可见时，第一次点击外部或菜单内容先收起键盘 */
  dismissKeyboardFirst?: boolean;

  /** Called when a tap is intercepted to dismiss the keyboard first. */
  onDismissKeyboardFirst?: () => void;

  /** 自定义头部内容（滚动区内首行，随列表滚动） */
  header?: React.ReactNode;

  /**
   * 弹层顶部固定插槽（menu 模式专用）：渲染在滚动区**上方**、不随列表滚动，供搜索框等
   * 常驻筛选输入（web 弹层结构 = 固定头 + 可滚动列表）。drawer 模式无此插槽——
   * drawer 的 `header` 经 FlatListDrawer subHeader 本就吸顶。
   */
  pinnedHeader?: React.ReactNode;

  /** 自定义底部内容 */
  footer?: React.ReactNode;

  /** item 标题行数 */
  itemNumberOfLines?: number;

  testID?: string;
}

/** 触发按钮的视觉窗口矩形（measureInWindow 量得；sticky header 场景已还原滚动偏移） */
export interface TriggerRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
