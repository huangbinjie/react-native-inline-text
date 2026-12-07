/**
 * @author zhengzhu
 * @date 2026-09-17
 * @description 标准 footer 按钮组（宿主无关）。产出内容、不渲染壳 —— 壳（白底/分割线/安全区/
 * 横边距）由宿主 footer 槽的 AppFooter 提供，因此屏幕与抽屉可共用同一组件，结构上不存在双壳。
 *
 * 覆盖的形态（对齐现有全部 footer 按钮场景）：
 * - 单主按钮：仅传 children（主按钮文案）+ 主按钮 props。
 * - 双按钮：额外传 secondaryText + onSecondaryPress，默认横向等宽平分（左 outlined 次按钮 +
 *   右主按钮，gap=10 对齐 ConfirmDrawer）。对齐 web 移动端布局时传 stackOnPhone：iPhone 纵向堆叠
 *   （主按钮在上、outlined 次按钮在下，web xs flexDirection column 同序）、iPad 保持横向。
 *   secondaryProps 透传给次按钮（如 `{ tone: 'error' }` 红色危险按钮）。
 * - 前置操作 + 主按钮：传 leading（如编辑态的红色删除图标按钮），与主按钮同行、主按钮撑满剩余
 *   宽度（自动 fullWidth，间距由 gap 控制）。覆盖现有三处手写 Row 的 delete+Save 形态。
 * - 顶部附属内容：传 topSlot（如分页），渲染在按钮上方并以 sizes.sm 间距垂直排列。
 *
 * **fullWidth**（继承自 AppButtonProps，语义收在本组件的**外层容器**）：宿主 footer 的主轴方向
 * 决定这个包装容器有没有确定宽度 —— 抽屉 footer 是 column（容器 `alignSelf: stretch` 已然满宽），
 * **屏幕** footer 是 row（`ScreenFrame.footerDirection` 默认 `'row'`），此时容器只有内容宽，
 * 里面的按钮会被压成「贴内容宽」而不是撑满整行。传 `fullWidth` 即给容器 `width: '100%'`，
 * 把按钮拉满整行 —— 对齐 web 单按钮 footer（MUI `Stack` 交叉轴 stretch 把 `EnhanceButton`
 * 拉满整行，`PostAdvancedSettingsFooter` 即此形态）。
 *
 * ⚠️ **不**把 fullWidth 转发成 AppButton 的 `flex: 1`：容器的 flexDirection 是 column（RN 默认），
 * flex:1 落在**主轴 = 纵向**，而容器高度是内容自适应 → 按钮高度会被压塌。横向撑满靠的正是
 * 「外层 width:100% + 交叉轴 stretch」，与 `FooterSlots` 的 iPhone 单 action 满宽插槽同一机制。
 *
 * 顶部间距：不在此处内置 —— 由宿主 footer 的 AppFooter 统一提供（默认 pt=sizes.sm=8）。
 * 历史上本组件自带 `Container pt={8}`（因 AppFooter 当时无默认顶边距），现职责归还底座，
 * 避免「壳 + 内容」两份顶部间距叠加，也避免顶层行布局里被当作行内间距。
 */
import type { ReactNode } from 'react';

import { Column, Container, Row } from "../../atoms/layout/index";
import {
  AppButton,
  type AppButtonProps,
} from "../../atoms/ui/AppButton";
import { useResponsiveState } from "../../../hooks/device/useResponsiveState";
import { sizes } from "../../../themes/appTheme";

export interface FooterButtonsProps extends AppButtonProps {
  /** 次按钮文案。传入时渲染双按钮（默认横向等宽平分：左 outlined 次按钮 + 右主按钮） */
  secondaryText?: string;
  /** 次按钮回调（仅 secondaryText 传入时生效） */
  onSecondaryPress?: () => void;
  /** 次按钮额外 props（如 tone='error' 让次按钮用红色组合） */
  secondaryProps?: AppButtonProps;
  /**
   * 双按钮自适应纵向（默认 false 恒横向，不影响既有消费方）：
   * true 时小档宽度（普通 iPhone / Duo 折叠，tier=small）纵向堆叠、
   * 中/大档（Duo 展开 / iPad）保持横向等宽平分。
   * 仅供对齐 web 移动端 xs column 布局的场景（如 TurnOnCoSellingDrawer）显式开启。
   */
  stackOnPhone?: boolean;
  /**
   * 前置操作插槽（左区 / iPhone 两行时首行），典型为编辑态的红色删除图标按钮。
   * 与主按钮同处一行时主按钮占满剩余宽度；主按钮此时自动 fullWidth。
   */
  leading?: ReactNode;
  /**
   * 顶部插槽：渲染在按钮上方，复用本组件的 footer 容器特性
   * （Container pt={sizes.sm} 顶部间距 + 宿主 footer 的横边距/底部安全区）。
   * 例如「Duplicate from other event」源活动列表的分页组件——
   * 避免在 footer 外层手动用 Column 包裹分页与按钮。
   * 有值时与按钮以 sizes.sm 间距垂直排列。
   */
  topSlot?: ReactNode;
  /** 双按钮纵向堆叠时的间距 / leading 与主按钮的间距（默认 10） */
  gap?: number;
}

export function FooterButtons({
  children,
  secondaryText,
  onSecondaryPress,
  secondaryProps,
  stackOnPhone = false,
  leading,
  topSlot,
  gap = 10,
  fullWidth = false,
  ...restProps
}: FooterButtonsProps) {
  // 仅 stackOnPhone 显式开启时自适应：小档宽度（普通 iPhone / Duo 折叠，tier=small）纵向堆叠
  // （web xs column），中/大档（Duo 展开 / iPad）横向；默认恒横向，不影响未开启的消费方
  // （hook 无条件调用后再与 prop 组合，rules-of-hooks 禁止 && 短路 hook 调用）
  const { isCompactScreen } = useResponsiveState();
  const stackVertically = stackOnPhone && isCompactScreen;

  // 主按钮：有 leading 时占满剩余宽度（与 leading 同行），否则沿用调用方传入样式
  const primaryButton = (
    <AppButton {...restProps} {...(leading ? { fullWidth: true } : null)}>
      {children}
    </AppButton>
  );

  // leading + 主按钮：主按钮撑满剩余宽度（Row 内 flex:1），不用 FooterSlots 的左右分置
  // ——后者的右区是 minWidth 150 兜底 + 右对齐，会把「删除图标 + 撑满主按钮」压成短按钮
  const primaryWithLeading = leading ? (
    <Row gap={gap} crossAxisAlignment="center">
      {leading}
      {primaryButton}
    </Row>
  ) : (
    primaryButton
  );

  let buttons: ReactNode;
  if (secondaryText !== undefined) {
    if (stackVertically) {
      buttons = (
        <Column gap={gap}>
          {primaryWithLeading}
          <AppButton
            variant="outlined"
            onPress={onSecondaryPress}
            {...secondaryProps}
          >
            {secondaryText}
          </AppButton>
        </Column>
      );
    } else {
      buttons = (
        <Row gap={gap}>
          <AppButton
            variant="outlined"
            fullWidth
            onPress={onSecondaryPress}
            {...secondaryProps}
          >
            {secondaryText}
          </AppButton>
          <AppButton fullWidth {...restProps}>
            {children}
          </AppButton>
        </Row>
      );
    }
  } else {
    buttons = primaryWithLeading;
  }

  // width 只在显式 fullWidth 时给：row 方向的屏幕 footer 里这个包装容器没有确定宽度
  // （见文件头「fullWidth」），给了才让内部按钮撑满整行；抽屉（column 宿主）靠 alignSelf
  // stretch 已然满宽，无需 width，故默认不传以免影响 `FooterSlots` action 槽（内容宽）里的用法
  return (
    <Container width={fullWidth ? '100%' : undefined}>
      {topSlot ? (
        <Column gap={sizes.sm}>
          {topSlot}
          {buttons}
        </Column>
      ) : (
        buttons
      )}
    </Container>
  );
}
