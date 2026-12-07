import { isString } from 'es-toolkit';
import type { ComponentProps, ReactNode } from 'react';

import { Column, Row } from "../atoms/layout/index";
import type { Alignment } from "../atoms/layout/types";
import { AppPressable } from "../atoms/ui/AppPressable";
import { Typography } from "../atoms/ui/Typography";
import { colors } from "../../themes/appTheme";

export interface SectionTitleProps extends Omit<
  ComponentProps<typeof Typography>,
  'children'
> {
  children: ReactNode;
}

/**
 * 区块标题默认文字样式（body2 / 700 / shades[900]），独立导出便于自定义标题节点复用与扩展。
 * 业务需要非纯文本标题（如标题后带 tooltip / 图标）或微调字号字重时，可基于此组件组合或透传 props。
 *
 * @example
 * <SectionTitle>纯文本标题</SectionTitle>
 * <SectionTitle variant="h6" weight="xl">大标题</SectionTitle>
 * <SectionTitle>活动描述 <InfoTooltip /></SectionTitle>
 */
export function SectionTitle({ children, ...restProps }: SectionTitleProps) {
  return (
    <Typography
      variant="body2"
      weight={700}
      color={colors.shades[900]}
      {...restProps}
    >
      {children}
    </Typography>
  );
}

export interface SectionProps extends Omit<
  ComponentProps<typeof Column>,
  'children' | 'gap'
> {
  /** 左侧图标（位于标题文本之前，垂直居中） */
  icon?: ReactNode;
  /**
   * 标题内容：
   * - 字符串 → 使用默认文字样式（SectionTitle：body2 / 700 / shades[900]）；
   * - 非字符串（ReactNode） → 直接渲染（自定义标题节点，可自带 tooltip / 图标 / 行内按钮）。
   * 不传则不渲染标题行。
   */
  title?: ReactNode;
  /** 透传给标题 Typography 的额外 props（覆盖 / 扩展默认文字样式，如改 h6 / 字重 / 颜色） */
  titleProps?: ComponentProps<typeof Typography>;
  /** 标题右侧插槽（edit / tooltip / 展开收起 等操作按钮），与标题两端对齐 */
  rightSlot?: ReactNode;
  /** 整行标题可点击（如跳转编辑）；与 rightSlot 共存时整行可点 */
  onPress?: () => void;
  /** 标题行主轴对齐，默认 'between'（标题左、操作右） */
  mainAxisAlignment?: Alignment;
  /** 标题行与内容的间距，默认 12 */
  contentGap?: number;
  children?: ReactNode;
}

/**
 * 通用区块（Section）：统一「左侧标题(+图标) + 右侧插槽」标题行与下方内容区，作为各业务区块的 base。
 *
 * 纯布局、无业务、无表面背景（需要卡片底 / 分隔线由调用方在外层包裹，或基于 Section 扩展，
 * 如 sale-details 的 SaleSectionCard 叠加 Container 表面）。
 *
 * 标题行：左侧 `icon` + `title`（字符串走默认文字样式，ReactNode 直接渲染），右侧 `rightSlot`，
 * 与标题两端对齐；`onPress` 存在时整行可点击。标题与内容同为外层 Column 子节点（gap=contentGap）。
 *
 * `title` 不传（或空串）时仅渲染内容区（标题行整体不渲染）。
 *
 * @example
 * // 字符串标题 + 右侧操作按钮
 * <Section title={t('Address')} rightSlot={<AppIconButton ... />}>
 *   <TextFieldForm name="venue" ... />
 * </Section>
 *
 * @example
 * // 自定义标题节点（复用默认文字样式 + 自定义 tooltip）
 * <Section
 *   title={<SectionTitle>活动描述 <InfoTooltip /></SectionTitle>}
 *   rightSlot={<TextLinkButton>Edit</TextLinkButton>}
 * >
 *   ...
 * </Section>
 *
 * @example
 * // 无标题区块：title 不传，仅渲染内容
 * <Section>
 *   <TextFieldForm name="title" ... />
 * </Section>
 */
export function Section({
  icon,
  title,
  titleProps,
  rightSlot,
  onPress,
  mainAxisAlignment = 'between',
  contentGap = 12,
  children,
  ...restProps
}: SectionProps) {
  const hasTitle = title != null && title !== '';

  const titleRow = hasTitle ? (
    <Row mainAxisAlignment={mainAxisAlignment} crossAxisAlignment="center">
      <Row gap={8} crossAxisAlignment="center" mainAxisSize="min">
        {icon}
        {isString(title) ? (
          <SectionTitle {...titleProps}>{title}</SectionTitle>
        ) : (
          title
        )}
      </Row>
      {rightSlot}
    </Row>
  ) : null;

  return (
    <Column gap={contentGap} {...restProps}>
      {onPress ? (
        <AppPressable onPress={onPress}>{titleRow}</AppPressable>
      ) : (
        titleRow
      )}
      {children}
    </Column>
  );
}
