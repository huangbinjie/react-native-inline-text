/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu danger 项图标的着色纯函数（克隆注入红色），
 *              从 DropdownMenu.tsx 拆出，行为不变。
 */
import { type ReactNode, cloneElement, isValidElement } from 'react';

import { colors } from "../../../themes/appTheme";

/**
 * danger 项 icon 与标题（dangerTitle red[700]）同步着红：菜单项 icon 是 ReactNode
 * （AppIcon 系元素，接收 color prop），克隆注入红色（调用方已显式传 color 时尊重之）；
 * 非 element 节点原样返回。tone 只覆盖标题不覆盖 icon 的不一致在此统一收口。
 */
export function withDangerIconColor(icon: ReactNode): ReactNode {
  if (!isValidElement<{ color?: string }>(icon)) return icon ?? null;
  return cloneElement(icon, { color: icon.props.color ?? colors.red[700] });
}
