import { isNumber } from 'es-toolkit';
import { useAtomValue } from 'jotai';
import React, { useMemo } from 'react';
import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import { Text as PaperText } from 'react-native-paper';

import { useScaledSizeOptional } from "../../../hooks/device/useResponsiveState";
import { TYPOGRAPHY_VARIANTS, colors, fontWeight } from "../../../themes/appTheme";

import type { TypographyProps } from './Typography.types';
import {
  debugAllowFontScalingAtom,
  fontScalingDebugOptions,
} from './fontScalingDebugState';

/**
 * RN 0.87 生成版样式类型属性均为 readonly，逐属性赋值需可变副本（迁移映射文档 §3 方案 A）
 */
type Writable<T extends object> = { -readonly [K in keyof T]: T[K] };

/**
 * Typography 组件 - 统一文字样式封装
 *
 * 基于 React Native Paper Text 组件，使用矩阵配置的语义化文字样式
 *
 * ## Variant 矩阵
 *
 * | Variant | 字号  | 粗细 | 行高系数 | 典型用途     |
 * |---------|-------|------|----------|--------------|
 * | `h1`    | 48px  | 700  | 1.4      | 主标题       |
 * | `h2`    | 32px  | 700  | 1.4      | 二级标题     |
 * | `h3`    | 24px  | 700  | 1.4      | 三级标题     |
 * | `h4`    | 20px  | 700  | 1.4      | 四级标题     |
 * | `h5`    | 18px  | 700  | 1.4      | 五级标题     |
 * | `h6`    | 16px  | 600  | 1.4      | 六级标题     |
 * | `body1` | 17px  | 500  | 1.4      | 重要正文     |
 * | `body2` | 15px  | 400  | 1.4      | 标准正文（默认） |
 * | `body3` | 13px  | 400  | 1.4      | 次要正文     |
 * | `body4` | 11px  | 400  | 1.4      | 次要正文     |
 */
export function Typography({
  children,
  weight,
  align,
  lineHeight: lineHeightProp,
  style,
  variant = 'body2',
  color = colors.shades[900],
  italic = false,
  underline = false,
  strikethrough = false,
  uppercase = false,
  responsive = false,
  allowFontScaling,
  ...restProps
}: TypographyProps) {
  const debugAllowFontScaling = useAtomValue(
    debugAllowFontScalingAtom,
    fontScalingDebugOptions,
  );
  // 响应式字号：按屏高Tier放大（compact=原值，regular +2，large +4）。
  // 无条件调用 hook（layers rule），responsive 通过 enabled 参数控制。
  const responsiveFontSize = useScaledSizeOptional(
    TYPOGRAPHY_VARIANTS[variant].fontSize,
    'typography',
    responsive,
  );

  /**
   * 计算最终样式
   */
  const computedStyle = useMemo<StyleProp<TextStyle>>(() => {
    const variantConfig = TYPOGRAPHY_VARIANTS[variant];

    // 使用 flatten 安全提取样式值（支持 StyleSheet.create 创建的样式）
    const flatStyle = style ? StyleSheet.flatten(style) : null;

    // 优先级：style.fontSize > responsive（启用时）> variant.fontSize
    const styleFontSize = flatStyle?.fontSize;
    const finalFontSize =
      styleFontSize ??
      (responsive ? responsiveFontSize : variantConfig.fontSize);

    // 获取最终 lineHeight系数：style.lineHeight > lineHeightProp > variant.lineHeight
    const styleLineHeightRatio = flatStyle?.lineHeight;
    const finalLineHeightRatio =
      styleLineHeightRatio ?? lineHeightProp ?? variantConfig.lineHeight;

    // 获取最终 fontWeight：style.fontWeight (number) > weight prop (string->number) > variant.fontWeight (number)
    const styleFontWeight = flatStyle?.fontWeight;
    const weightFromProp = (() => {
      if (!weight) return variantConfig.fontWeight;
      return isNumber(weight) ? weight : fontWeight[weight];
    })();
    const finalFontWeight = styleFontWeight ?? weightFromProp;

    const styles: Writable<TextStyle> = {
      fontSize: finalFontSize,
      fontWeight: finalFontWeight as TextStyle['fontWeight'],
      // fontFamily：仅在 style 显式声明时透传（避免 undefined 污染样式与快照）
      ...(flatStyle?.fontFamily !== undefined
        ? { fontFamily: flatStyle.fontFamily }
        : {}),
      ...(flatStyle?.letterSpacing !== undefined
        ? { letterSpacing: flatStyle.letterSpacing }
        : {}),
      // 计算最终行高 = finalFontSize × finalLineHeightRatio，保留2位小数
      lineHeight: Math.round(finalFontSize * finalLineHeightRatio * 100) / 100,
      // color：style.color > color prop > 默认值
      ...(flatStyle?.color !== undefined ? { color: flatStyle.color } : {}),
      ...(color && flatStyle?.color === undefined ? { color } : {}),
    };

    // 对齐方式
    if (align) {
      styles.textAlign = align;
    }

    // 文字装饰
    const decorations: string[] = [];
    if (underline) decorations.push('underline');
    if (strikethrough) decorations.push('line-through');
    if (decorations.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      styles.textDecorationLine = decorations.join(' ') as any;
    }

    if (uppercase) styles.textTransform = 'uppercase';

    // 斜体
    if (italic) {
      styles.fontStyle = 'italic';
    }

    return styles;
  }, [
    variant,
    style,
    lineHeightProp,
    weight,
    color,
    align,
    underline,
    strikethrough,
    uppercase,
    italic,
    responsive,
    responsiveFontSize,
  ]);

  return (
    // RN 0.87 迁移：Paper Text 的 ref 槽位类型（RefObject<TextRef>）与生成版 Text 组件
    // props 里的 ref（Ref<TextInstance>）互相不可赋值，spread 前做一次类型收口（运行时不变）
    <PaperText
      {...(restProps as unknown as React.ComponentProps<typeof PaperText>)}
      allowFontScaling={
        allowFontScaling ?? (debugAllowFontScaling ? undefined : false)
      }
      style={computedStyle}
    >
      {children}
    </PaperText>
  );
}
