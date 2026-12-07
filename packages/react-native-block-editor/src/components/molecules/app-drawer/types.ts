/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉公共类型（AppDrawer 的 props 契约 + 两抽屉共用背景渐变参数）：
 *              AppDrawerProps 集中在此（组件文件 re-export 保持既有导入路径不破）；
 *              FullScreenDrawer 的 props 契约由其组件文件自有定义（2026-09-22 重写后）。
 */
import { type StyleProp, type ViewStyle } from 'react-native';

import type { AppFooterProps } from "../footer/AppFooter";

/** 抽屉统一背景渐变参数（AppDrawer / FullScreenDrawer / DrawerBackground 共用单一来源） */
export interface DrawerGradientProps {
  colors: string[];
  locations?: number[];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
}

export interface AppDrawerProps {
  /** 是否显示抽屉 */
  visible: boolean;
  /** 抽屉内容 */
  children?: React.ReactNode;
  /** 抽屉统一背景层，位于 header/body/footer 之后 */
  background?: React.ReactNode;
  /**
   * 抽屉背景渐变（LinearGradient）。作为最底层背景层铺满整个 drawerSurface（位于 header/body/footer 之后），
   * 用于「整个抽屉统一渐变背景」场景（如创建完成页 #EBFCCF → iosBg）。
   * 与 `background` 可叠加：渐变先渲染（更靠底），`background` 节点后渲染（更靠上）。
   */
  backgroundGradient?: DrawerGradientProps;
  /** 关闭抽屉事件（可选，存在时自动显示关闭按钮） */
  onClose?: () => void;
  /** 开启动画正常结束后触发，可用于延迟聚焦；关闭、卸载或动画被打断时不触发 */
  onOpened?: () => void;
  /** 关闭动画正常结束后触发；初始隐藏、重开打断或卸载时不触发 */
  onClosed?: () => void;
  /** 点击外部（遮罩）是否可以关闭（贴底抽屉；modal 弹窗点遮罩恒不关闭，见 modal 注释） */
  dismissable?: boolean;
  /**
   * 下拉关闭（默认 true）。底部非 modal 抽屉始终支持下拉关闭：
   * 无可滚动容器（默认 View）时由 Drawer 直接跟手下拉；有滚动容器时滚动优先，
   * 内容滚动到顶部后继续下拉 → 控制权交给 Drawer，松手超阈值关闭、未达阈值回弹。
   * 显式关闭可用于 content 内嵌滚动容器（如 FormKeyboardAwareScrollView）且不想被接管的情形。
   */
  pullToClose?: boolean;
  /** 打开抽屉时是否先收起键盘 */
  dismissKeyboardOnOpen?: boolean;
  /** 点击抽屉内部时是否允许收起键盘 */
  dismissKeyboardOnTouch?: boolean;
  /** 自定义样式 */
  style?: StyleProp<ViewStyle>;
  /** 自定义遮罩层样式 */
  overlayStyle?: StyleProp<ViewStyle>;

  /** 自定义抽屉阴影样式 */
  shadowStyle?: StyleProp<ViewStyle>;
  /** 弹出位置 */
  placement?: 'bottom' | 'top';
  /** 动画持续时间（毫秒） */
  animationDuration?: number;
  /** 最大高度比例（默认0.9） */
  maxHeightPercentage?: number;
  /**
   * 关闭时是否销毁内容（默认true）。关闭动画结束后卸载 children，下次打开时重新挂载。
   *
   * **组织模式**：外层组件只渲染 `<AppDrawer destroyOnClose>`，children 是一个独立的 Content 组件，
   * Content 内部管理所有状态（Form、useState、useRef 等）。
   * 关闭时 Content 整体卸载，重新打开时以新 props 挂载，所有状态自然重置，
   * 无需手动同步 initialValues 等外部 props 到内部 state。
   *
   * **反模式**：在 AppDrawer 外层组件中持有 useState/useRef（如 isSaving、formRef、initialValues），
   * 这些状态不会随 destroyOnClose 销毁，因为外层组件未卸载。
   *
   * @example
   * ```tsx
   * // ✅ 正确：状态在 Content 内部，destroyOnClose 会一起销毁
   * function MyDrawer({ visible, onClose, data }) {
   *   return (
   *     <AppDrawer destroyOnClose visible={visible} onClose={onClose}>
   *       <MyDrawerContent data={data} onClose={onClose} />
   *     </AppDrawer>
   *   );
   * }
   * function MyDrawerContent({ data, onClose }) {
   *   const [isSaving, setIsSaving] = useState(false);   // ✅ 关闭时销毁
   *   const formRef = useRef<FormRef>(null);              // ✅ 关闭时销毁
   *   const initialValues = computeFromData(data);        // ✅ 重新挂载时用最新 data
   *   // ...
   * }
   *
   * // ❌ 错误：状态在外层，destroyOnClose 无法销毁
   * function MyDrawer({ visible, onClose, data }) {
   *   const [isSaving, setIsSaving] = useState(false);   // ❌ 关闭后仍在
   *   const formRef = useRef<FormRef>(null);              // ❌ 关闭后仍在
   *   return (
   *     <AppDrawer destroyOnClose visible={visible} onClose={onClose}>
   *       <Form initialValues={initialValues} ref={formRef}>...</Form>
   *     </AppDrawer>
   *   );
   * }
   * ```
   */
  destroyOnClose?: boolean;
  /** 延迟 body 挂载一帧，减少复杂内容吞掉抽屉首帧动画的概率 */
  deferContentMount?: boolean;
  /**
   * 下部**延迟渲染区**：内容在开启动画结束后才挂载，用于把重内容（拖拽列表 / 长列表 /
   * 大表格）与滑入动画错开——动画期间只渲染壳与 `children`（上部，即时渲染）。
   * 挂载时刻 = `animationDuration`（动画结束），无需外部配置。
   *
   * 与 `children` 同处内容容器（BodyContainer / `container`）内、渲染在 `children` 之后：
   * 容器的默认横边距（`contentPaddingStyle`）对两区一视同仁，无需额外处理。
   * **两区之间**的间距由消费方自理：`children` 是 Fragment 时给 `containerProps.style` 配
   * gap（两区同时生效）；`children` 是单个包裹元素（如 Column）时，把两区一起放进该包裹元素。
   * 双区渲染时 `footer` 与延迟区同 gate：本区挂载（开启动画结束）后方渲染 footer，保持同步。
   */
  deferredContent?: React.ReactNode;
  /** 无 deferredContent 槽时，仍将 footer 与抽屉开启动画同 gate（如虚拟列表数据面）。 */
  deferFooter?: boolean;
  // 头部相关
  /** 标题文本，存在时自动显示头部 */
  title?: string;
  /** 自定义中央标题内容（如 HeaderTitle 的 title+meta 组合），优先于 title 文本；
   *  保留自动头部的左右槽位（headerLeft/关闭按钮）不变。header 插槽优先级更高（完全替代） */
  headerTitle?: React.ReactNode;
  /** 自定义头部插槽（优先级高于 title） */
  header?: React.ReactNode;
  /** 头部左侧插槽（标题居中布局的左槽位，默认占位 width=24）。StackDrawer 用此注入返回按钮 */
  headerLeft?: React.ReactNode;
  /** 不适用自定义头部 */
  showHeaderBorder?: boolean;
  /** 头部下边框颜色，仅在 showHeaderBorder=true 时生效。默认 colors.shades[200] */
  headerBorderColor?: string;
  /** 是否在头部显示关闭按钮（默认为 true） */
  showCloseButton?: boolean;
  /** 头部图标颜色 */
  headerIconColor?: string;
  /**
   * 通栏副头部：渲染在标题头部之下、内容区之上（不随内容滚动）。
   *
   * 默认白底 + 左右 sizes.md 边距（与内容区对齐）。横向滚动场景（filter chips / 时间选择）
   * 用 subHeaderStyle 覆盖边距为 0，内部 ScrollView 用 contentContainerStyle 自管左右边距，
   * 实现通栏滚动视觉效果（内容可滚到抽屉边缘，首尾留边距）。
   */
  subHeader?: React.ReactNode;
  /** 通栏副头部容器样式（覆盖默认白底 + 横边距） */
  subHeaderStyle?: StyleProp<ViewStyle>;
  // 固定高度（默认 '90%'，大量内容抽屉零配置；传 null = 自适应，确认/通知抽屉用）
  height?: number | `${number}%` | null;
  /**
   * 最小高度（数字=像素，或 `${number}%`=屏高百分比）。
   * autoHeight 模式下保证抽屉至少该高度（内容少时撑到 minHeight，内容多则继续撑高至 maxHeightPercentage 上限并滚动）；
   * 与 height 同时传时以固定 height 为准。
   */
  minHeight?: number | `${number}%`;
  /** 固定宽度（覆盖 iPad modal 自动宽度），仅 modal 模式生效 */
  width?: number;
  // 脚部相关
  /** 自定义脚部插槽，自动添加安全边距。函数形式用于渲染时求值（如读取最新闭包状态） */
  footer?: React.ReactNode | (() => React.ReactNode);
  footerStyle?: StyleProp<ViewStyle>;
  /**
   * footer 顶部分割线 + 阴影（**同时开关**，AppDrawer 族默认 false、opt-in）。
   * 两者是同一视觉意图（footer 与内容分层）的两个表现，故合并为一个属性，不再分开控制
   * —— 历史上 footerBorder/footerShadow 大量不成对（仅阴影 25 处、仅边线 10 余处）。
   * 阴影由 `AppFooter` 内按 `border` 派生 `elevation`（屏幕侧 2026-09-17 起同一规则），
   * **页面级宿主（ScreenFrame 屏幕族 / FullScreenDrawer）同名属性默认 true**（2026-10-27
   * 用户口径：页面级 footer 都要顶部阴影）——仅本 AppDrawer 族保持默认 false。
   * **列表抽屉例外：`FlatListDrawer` 默认 true**（2026-11-03 用户口径：涉及列表的抽屉
   * 不分全屏与否 footer 阴影都要开；显式 false 可关）。
   */
  footerBorder?: boolean;
  /** 特例：保留分割线但不显示阴影时传 0。 */
  footerElevation?: AppFooterProps['elevation'];
  /** footer 内容主轴方向（默认 'column'，多按钮竖排） */
  footerDirection?: 'row' | 'column';
  /**
   * footer 顶部内边距（默认 sizes.sm = 8，底座内置标准顶边距）。不需要的传 0 关闭；
   * 需要更大间距的显式传。
   */
  footerPaddingTop?: number;
  /** 掘依 body（内容区）背景色，默认透明（透 drawerSurface 默认白底）。
   *  只作用于 BodyContainer 自身（ScrollView/View 容器层），不影响 header/footer。 */
  bodyBackgroundColor?: string;
  /** 容器组件，用于包裹主要内容区域（children） */
  container?: React.ComponentType<Record<string, unknown>>;
  /** 是否将内容旋转 180 度，用于面向客户的反向展示 */
  reverseContent?: boolean;
  /** 传递给容器的属性（style → View/ScrollView 容器样式；contentContainerStyle → ScrollView 内容样式，覆盖默认 padding） */
  containerProps?: Record<string, unknown>;
  /**
   * 模态对话框模式：在 iPad 上居中显示，固定宽度。
   * **modal 弹窗点击遮罩不触发关闭**（2026-11-06 用户口径「iPad 弹窗模式时点击遮罩区域
   * 不要自动触发 close」）：点遮罩仅收起键盘，关闭走头部关闭按钮 / footer 按钮
   * （ConfirmDrawer 等 iPad 居中确认弹窗同样如此）。贴底抽屉（iPhone / modal={false}）
   * 维持点遮罩关闭；`dismissable={false}` 行为不变（本来就不关）。
   */
  modal?: boolean;
  /** 自定义 z-index 层级 */
  zIndex?: number;
}

// 2026-09-22：旧 `FullScreenDrawerProps` 已删除——全屏抽屉重写后（ScreenFrame 内核版，
// 定名回 FullScreenDrawer）Props 接口由组件文件自有定义并导出（`./FullScreenDrawer`），
// 本文件不再承载其 props 契约；`DrawerGradientProps` 仍为两抽屉背景渐变共用单一来源。
