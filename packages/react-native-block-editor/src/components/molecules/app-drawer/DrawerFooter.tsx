/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description AppDrawer footer 渲染块（自 AppDrawer.tsx 拆出，行为不变）：把逻辑值（函数形式）
 *              求值后交给共享底座 AppFooter；无内容（undefined / null / false）时不渲染。
 *              宿主语义经 props 显式表达（border 分割线+阴影同时开关 / direction / paddingTop /
 *              bottomPadding），横边距固定 sizes.md；footerStyle 仅作特例覆盖，不承载标准语义。
 */
import { isFunction } from 'es-toolkit';
import { type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';

import {
  AppFooter,
  type AppFooterProps,
} from "../footer/AppFooter";
import { sizes } from "../../../themes/appTheme";

export interface DrawerFooterProps {
  /** footer 插槽：ReactNode 或 () => ReactNode（函数形式用于渲染时求值，如读取最新闭包状态） */
  footer?: ReactNode | (() => ReactNode);
  /** 顶部分割线 + 阴影（同时开关，默认 false） */
  border?: boolean;
  elevation?: AppFooterProps['elevation'];
  /** 内容主轴方向（默认 'column'，多按钮竖排） */
  direction?: 'row' | 'column';
  /** 顶部内边距（默认 sizes.sm） */
  paddingTop?: number;
  /** 底部内边距（modal = sizes.md；贴底抽屉 = 底部安全区） */
  bottomPadding: number;
  /** 特例样式覆盖（标准语义请用上方属性） */
  style?: StyleProp<ViewStyle>;
}

export function DrawerFooter({
  footer,
  border = false,
  elevation,
  direction,
  paddingTop,
  bottomPadding,
  style,
}: DrawerFooterProps) {
  const renderedFooter = isFunction(footer) ? footer() : footer;

  if (
    renderedFooter === undefined ||
    renderedFooter === null ||
    renderedFooter === false
  ) {
    return null;
  }

  return (
    <AppFooter
      border={border}
      elevation={elevation}
      direction={direction}
      horizontalPadding={sizes.md}
      paddingTop={paddingTop}
      bottomPadding={bottomPadding}
      style={style}
    >
      {renderedFooter}
    </AppFooter>
  );
}
