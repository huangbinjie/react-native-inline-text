import type { StyleProp, TextStyle } from 'react-native';
import type { TextProps } from 'react-native-paper';

import { ComponentSize, TypographyVariant } from "../../../themes/appTheme";

type PaperTextProps = TextProps<StyleProp<TextStyle>>;

/**
 * 字体粗细 - 5档系统
 *
 * - xs: 300
 * - sm: 400
 * - md: 500 (默认)
 * - lg: 600
 * - xl: 700
 * - xxl: 900
 */
export type TypographyWeight = ComponentSize;

/**
 * 对齐方式
 */
export type TypographyAlign = 'left' | 'center' | 'right';

/**
 * Typography 组件 Props
 */
export interface TypographyProps extends Omit<
  PaperTextProps,
  'variant' | 'style' | 'children'
> {
  /**
   * 文字内容或子元素
   */
  children?: React.ReactNode;

  /**
   * 语义化变体
   *
   * @default 'body2'
   */
  variant?: TypographyVariant;

  /**
   * 字体粗细 - 5档系统
   *
   * - xs: 300
   * - sm: 400
   * - md: 500
   * - lg: 600
   * - xl: 700
   * - xxl: 900
   */
  weight?: TypographyWeight;

  /**
   * 文字颜色
   *
   * @default colors.shades.900
   */
  color?: string;

  /**
   * 对齐方式
   */
  align?: TypographyAlign;

  /**
   * 行高系数（实际行高 = fontSize × lineHeight）
   *
   * @example 1.5 表示行高为字体大小的 1.5 倍
   */
  lineHeight?: number;

  /**
   * 是否斜体
   *
   * @default false
   */
  italic?: boolean;

  /**
   * 下划线
   * - false: 无下划线
   * - true: 使用默认间距（2px）
   * - number: 自定义下划线与文字的间距（像素值）
   *
   * @default false
   */
  underline?: boolean | number;

  /**
   * 删除线
   *
   * @default false
   */
  strikethrough?: boolean;
  uppercase?: boolean;

  /**
   * 文字截断（省略号）
   */
  numberOfLines?: number;

  /**
   * 是否按屏幕Tier自动放大字号（compact=设计稿原档，regular +2px，large +4px）。
   * 启用后 `variant.fontSize` 会随屏高断点（701/861）对应缩放，lineHeight 按放大后的 fontSize 重新计算保持比例。
   *
   * @default false
   */
  responsive?: boolean;

  /**
   * 自定义样式
   */
  style?: StyleProp<TextStyle>;
}
