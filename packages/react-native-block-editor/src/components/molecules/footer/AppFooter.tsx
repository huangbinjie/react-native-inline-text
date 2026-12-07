/**
 * @author zhengzhu
 * @date 2026-09-17
 * @description 通用底部展示组件（全仓 footer 的唯一底座）。三类职责：
 *
 * 1. 壳：白底 + 顶部分割线 + 横边距 + 上下内边距 + 底部安全区 + 阴影。屏幕与抽屉的差异一律由宿主
 *    经 props 显式表达（border / horizontalPadding / direction / paddingTop / bottomXxx），不再依赖
 *    「屏幕默认真、抽屉默认假」这类隐式分歧 —— 历史上这些分歧以注释 + footerStyle 补丁的形式散落在
 *    各屏幕/抽屉里（如「AppDrawer footer 宿主 paddingTop 固定 0」）。
 * 2. 槽位：leading / action 两个内容槽 + children 逃生舱。设备差异（iPad 横屏恒单行左右 /
 *    纵屏随 vertical 堆叠、iPhone 单行或两行、右侧 action 最小宽度兜底）由内部原语 FooterSlots
 *    统一承载，宽布局判定单一来源见同目录 useFooterWideLayout。
 * 3. 扩展：FooterButtons / FooterPaginationAction 等业务 footer 组件只产出内容、不渲染壳，复用
 *    导出的 FooterSlots 做排布，由宿主 footer 槽包裹 —— 结构上不存在双壳。
 *
 * 用法（宿主）：
 * ```tsx
 * // 屏幕：有分割线，横边距走断点值
 * <AppFooter border horizontalPadding={contentPadding} bottomSafeArea={inset}>{footer}</AppFooter>
 * // 抽屉：无分割线、内容竖向堆叠（顶部 8 间距由组件内置）
 * <AppFooter border={footerBorder} horizontalPadding={sizes.md} direction="column">
 *   {footer}
 * </AppFooter>
 * // 声明式槽位（简单 footer 不必手写排布）：
 * <AppFooter border leading={<Pagination .../>} action={<AppButton>Add</AppButton>} />
 * ```
 *
 * 注意：本组件刻意不依赖 Pagination —— 基础组件引入 Pagination 会经 DropdownMenu →
 * FlatListDrawer → AppDrawer 形成循环依赖（dpdm 会报）。「分页 + 主按钮」的组装归
 * FooterPaginationAction（业务预设），它把分页作为 leading 传入 FooterSlots。
 */
import React, {
  type ComponentProps,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
  cloneElement,
  isValidElement,
} from 'react';
import {
  StyleProp,
  StyleSheet,
  View,
  ViewProps,
  ViewStyle,
} from 'react-native';
import { Surface } from 'react-native-paper';

import { Column, Row } from "../../atoms/layout/index";
import { colors, sizes } from "../../../themes/appTheme";

import { useFooterWideLayout } from './useFooterWideLayout';

type SurfaceElevation = NonNullable<
  ComponentProps<typeof Surface>['elevation']
>;

/** iPhone 两行模式（首行插槽 + 次行主操作）的行列间距，对齐历史 <Column gap={8}> */
const IPHONE_STACK_GAP = 8;
/**
 * 左右布局右侧 action 最小宽度（设计约定：iPad/iPhone 左右排布时主按钮至少 150，
 * 避免被父级 space-between 压缩致 pill 塌缩、文字贴边、右侧空间失效；对齐 confirm and continue
 * 的 iPad 右对齐主按钮范式）。
 */
const ACTION_MIN_WIDTH = 150;
const ACTION_MIN_WIDTH_STYLE: ViewStyle = { minWidth: ACTION_MIN_WIDTH };

/**
 * 渲染右侧 action 插槽（左右布局、右对齐专用，iPad 与 iPhone 有 leading 时）：
 * 外层 View flexShrink:0 + minWidth 预留最小宽度且不被压缩；单节点（按钮）克隆注入同款 minWidth，
 * 使按钮 pill 本身 ≥150（即使文案极短也不塌缩）；多节点（fragment）回落外层兜底。
 */
function renderActionSlot(action: ReactNode): ReactNode {
  if (!action) {
    return null;
  }
  const element = action as ReactElement<{ style?: StyleProp<ViewStyle> }>;
  const child = isValidElement(action)
    ? cloneElement(element, {
        style: [ACTION_MIN_WIDTH_STYLE, element.props.style],
      })
    : action;
  return (
    <View style={[styles.actionSlot, ACTION_MIN_WIDTH_STYLE]}>{child}</View>
  );
}

/**
 * 渲染 iPad 左半区（单行左右布局专用）：仅 leading 时**直出撑满整行**——分页根节点
 * flex:1 才能生效、meta「Page: n Of n」贴容器右缘，min 包裹会把它锁成内容宽挤在左边；
 * 与 action 并存时**min 包裹**——按内容自然宽度，避免子节点 flex:1 撑满把右半区挤出。
 * 无 leading 返回 null。
 */
function renderTabletLeading(
  leading: ReactNode,
  hasAction: boolean,
): ReactNode {
  if (!leading) {
    return null;
  }
  if (!hasAction) {
    return leading;
  }
  return (
    <Row mainAxisSize="min" crossAxisAlignment="center">
      {leading}
    </Row>
  );
}

export interface FooterSlotsProps {
  /** 左区 / 首行插槽（与 action 分置的两端之一）。iPad 居左、iPhone 两行时首行。 */
  leading?: ReactNode;
  /** 右区 / 次行主操作节点，原样渲染（按钮/分页样式归消费方）。iPad 居右、iPhone 两行时次行。 */
  action?: ReactNode;
  /**
   * 是否两行（垂直）布局。中/大档宽度恒单行左右、忽略此值，**唯一例外** = 抽屉宿主同时传
   * `stackOnIpadPortrait`（medium 档 + 有分页 → 与 small 同走上下堆叠，
   * 判定见 useFooterWideLayout；用户反馈：仅「抽屉 × 中档宽度」双行，屏幕 footer 保持单行）。
   * 默认 false（单行左右）。
   * 例：FooterPaginationAction 在有分页时传 true，让分页独占首行、主按钮落次行。
   */
  vertical?: boolean;
  /**
   * **仅抽屉宿主传**：medium 档（Duo 展开 / iPad 纵屏，width 467–1132）时允许 `vertical`
   * 生效（「分页 + 按钮」双行）。抽屉可用宽度不够放单行；屏幕 footer 不传 → 仍恒单行。
   * 历史名保留（旧语义 = iPad 纵屏）。见 useFooterWideLayout。
   */
  stackOnIpadPortrait?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * 内容排布原语（**不渲染壳**）：窗口自适应的 leading/action 布局，供 AppFooter 槽位与
 * FooterPaginationAction 等「内容组件」共用，保证全仓只有一份 iPad/iPhone 排布规则。
 *
 * - large（width ≥ 1133，iPad 横屏级宽度）：恒单行左右（Row space-between）；仅 action 时
 *   整体右对齐（confirm and continue 范式）。左半区在**有 action** 时 min 包裹（防子节点
 *   flex:1 挤掉右半区）；**仅 leading** 时直出撑满，让分页 meta 贴容器右缘（见
 *   FooterPaginationAction 纯分页场景）。
 * - medium（467–1132，Duo 展开 / iPad 纵屏 / 部分横屏分屏）：恒单行左右；**唯一例外** =
 *   抽屉宿主传 `stackOnIpadPortrait` 且 `vertical`（「分页 + 按钮」等显式 vertical 的抽屉
 *   footer 与 small 同走上下堆叠——抽屉可用宽度不够放单行；用户反馈：仅「抽屉 × 中档宽度」
 *   双行，屏幕 footer 保持单行）。
 * - small（width ≤ 466，iPhone / Duo 折叠 / iPad 窄窗口）horizontal（默认）：有 leading 时
 *   两端分置；仅 action 时满宽插槽拉满整行。
 * - small vertical：首行 leading、次行 action；仅 leading 时直出（避免多重顶距叠加）。
 */
export function FooterSlots({
  leading,
  action,
  vertical = false,
  stackOnIpadPortrait = false,
  style,
}: FooterSlotsProps) {
  // ⚠️ hook 必须无条件调用（rules-of-hooks）。宽布局（恒单行）判定单一来源见 useFooterWideLayout：
  // large 恒单行；medium 仅「抽屉 opt-in + 显式 vertical（分页 footer）」时与 small 同走堆叠
  const isWideLayout = useFooterWideLayout(vertical, stackOnIpadPortrait);

  const hasLeading = Boolean(leading);
  const hasAction = Boolean(action);

  if (!hasLeading && !hasAction) {
    return null;
  }

  // ---- iPad 宽布局（横屏，或纵屏未 opt-in 抽屉堆叠）：恒单行左右布局 ----
  if (isWideLayout) {
    return (
      <Row
        // 有 leading 时两端分置（左区居左、右区居右）；仅 action 时整体右对齐（confirm and continue）
        mainAxisAlignment={hasLeading ? 'between' : 'end'}
        crossAxisAlignment="center"
        style={style}
      >
        {renderTabletLeading(leading, hasAction)}
        {hasAction ? renderActionSlot(action) : null}
      </Row>
    );
  }

  // ---- iPhone ----
  if (vertical) {
    // 仅 leading（无 action）：直出，不套 Column/Row，避免与宿主 footer padding 叠加成多重顶距
    if (!hasAction) {
      return <>{leading}</>;
    }
    return (
      <Column gap={IPHONE_STACK_GAP} style={style}>
        <Row crossAxisAlignment="center">{leading}</Row>
        {action}
      </Column>
    );
  }

  // horizontal：单行左右（左区 leading 居左、右区 action 居右）
  // iPhone 仅 action（无 leading）：无脑直接返回按钮，不进左右布局。外层 width:100% 满宽插槽
  // （column 默认交叉轴 stretch）把按钮拉满整行——不依赖子按钮转发 style/fullWidth（AppButton 的
  // style 落在内部 RNP Button、相对其内容宽外层 View 会失效，FooterButtons 等封装同此路径）
  if (!hasLeading) {
    return <View style={[styles.fullWidthSlot, style]}>{action}</View>;
  }
  return (
    <Row mainAxisAlignment="between" crossAxisAlignment="center" style={style}>
      <Row mainAxisSize="min" crossAxisAlignment="center">
        {leading}
      </Row>
      {renderActionSlot(action)}
    </Row>
  );
}

export interface AppFooterProps extends ViewProps {
  /**
   * 是否显示顶部 1px 分割线。**必传** —— 屏幕默认有、抽屉默认无的隐式分歧由此消除，
   * 调用方显式表达意图；也用于避免与内容自带顶部线重叠成双分割线。
   */
  border: boolean;
  /** 分割线颜色（默认 colors.shades[100]）。个别屏幕需要更浅的线时显式传（如 SendEmailScreen）。 */
  borderColor?: string;
  /**
   * 横边距（默认 20，保留历史 AppFooter 基础边距）。屏幕传断点值
   * （useScreenHorizontalPadding：iPhone 16 / iPad 64 / 宽屏居中），抽屉传 sizes.md(16)。
   * 可被 style.paddingHorizontal 覆盖（如 ProductDetailDrawer 要通栏）。
   */
  horizontalPadding?: number;
  /** 内容主轴方向（默认 'row'）。抽屉传 'column' 便于多按钮竖排。 */
  direction?: ViewStyle['flexDirection'];
  /**
   * 顶部内边距（默认 sizes.sm = 8）。**内置标准顶边距**——footer 内容不再各自补
   * `<Container pt={8}>`（历史上缺失默认值时留下的症状）。不需要的传 0 关闭（如
   * HomeScreen 的 CTA、ProductDetailDrawer 的汇总行）；需要更大间距的显式传（如
   * ManageAllEvents 12、订单列表 16）。
   */
  paddingTop?: number;
  /** 底部安全区高度，加到 paddingBottom（默认 0） */
  bottomSafeArea?: number;
  /** 直接覆盖 paddingBottom（优先于 sizes.sm + bottomSafeArea） */
  bottomPadding?: number;
  /**
   * Surface 阴影 elevation。**默认随 `border` 派生**（border 开 → 4，关 → 0）——
   * 顶部分割线与阴影是同一视觉意图（footer 与内容分层）的两个表现，故默认一起开关，
   * 宿主无需各自传参（历史上 ScreenContainer 漏传导致「有边线无阴影」）。
   * 仅需单独覆盖时显式传。
   */
  elevation?: SurfaceElevation;
  // ---- 槽位（委托 FooterSlots 做设备自适应排布）----
  /** 左区 / 首行插槽（与 action 分置的两端之一）。iPad 居左、iPhone 两行时首行。 */
  leading?: ReactNode;
  /** 右区 / 次行主操作节点，原样渲染（样式归消费方）。iPad 居右、iPhone 两行时次行。 */
  action?: ReactNode;
  /**
   * 是否两行（垂直）布局。iPad 横屏恒单行左右、忽略此值；iPad 纵屏（窗口宽 ≤ 高）仅抽屉
   * 宿主经 FooterPaginationAction 同时传 `stackOnIpadPortrait` 时随此值堆叠（屏幕 footer
   * 纵屏保持单行；判定见 useFooterWideLayout，默认 false 单行左右）。
   * 分页 + 主按钮的两行场景由 FooterPaginationAction 传 true，见该组件。
   */
  vertical?: boolean;
}

export const AppFooter = ({
  children,
  style,
  border,
  borderColor = colors.shades[100],
  horizontalPadding = 20,
  direction = 'row',
  paddingTop = sizes.sm,
  bottomSafeArea = 0,
  bottomPadding,
  elevation,
  leading,
  action,
  vertical = false,
  ...restProps
}: PropsWithChildren<AppFooterProps>) => {
  const computedPaddingBottom = bottomPadding ?? sizes.sm + bottomSafeArea;
  // 分割线与阴影一起开关（见 elevation 文档）
  const resolvedElevation = elevation ?? (border ? 4 : 0);
  const hasSlots = leading != null || action != null;

  return (
    <Surface
      {...restProps}
      style={[
        styles.footer,
        {
          paddingTop,
          paddingBottom: computedPaddingBottom,
          flexDirection: direction,
          paddingHorizontal: horizontalPadding,
          borderTopWidth: border ? 1 : 0,
          borderColor,
        },
        style,
      ]}
      elevation={resolvedElevation}
    >
      {hasSlots ? (
        <FooterSlots leading={leading} action={action} vertical={vertical} />
      ) : null}
      {children}
    </Surface>
  );
};

const styles = StyleSheet.create({
  footer: {
    backgroundColor: colors.white.a100,
  },
  // 右侧 action 插槽：不压缩 + 最小宽度兜底（左右布局右侧主按钮不被 space-between 挤出）
  actionSlot: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // iPhone 仅 action 满宽插槽：width:100% + 默认 column/交叉轴 stretch，任意按钮直接拉满整行
  fullWidthSlot: {
    width: '100%',
  },
});
