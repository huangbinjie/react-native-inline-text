/**
 * DevBadge — 开发模式标记角标。
 *
 * 两种形态（生产 `!__DEV__` 时整棵不渲染，含 children）：
 * - **容器角标**（默认，传 children）：包裹目标，在其右上角悬浮橙色 "DEV" 角标
 *   （absolute 定位，溢出容器 2px、不占布局空间）。
 *   @example <DevBadge><SomeOptionCard /></DevBadge>
 * - **独立角标**（不传 children）：DEV 角标转为流内布局，root 尺寸贴合角标本体，
 *   用于菜单行尾插槽（`DropdownMenuItem.trailing`）这类无法包裹目标的场景——
 *   角标在槽内正常居中，不溢出、不占额外空间。
 *   @example <DevBadge testID="xxx-dev-tag" />
 *
 * ⚠️ 消费方在「门控包裹」之外（如菜单 trailing prop）挂载时，标记本身虽自带
 * `__DEV__` 门控，但槽位是否渲染需消费方同步按 `__DEV__` 省略（否则残留空槽），
 * 见 postToolsMenuModel 的 devTrailing 注释。
 *
 * @author zhengzhu
 * @date 2026-10-14
 * @description 仅 __DEV__ 可见的 DEV 标记（容器角标 / 独立角标两形态），生产整棵不渲染。
 */
import type { ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors, orange } from "../../../themes/appTheme";

interface DevBadgeProps extends ViewProps {
  /** 包裹目标；缺省 = 独立角标模式（流内布局，root 尺寸 = 角标本体） */
  children?: ReactNode;
  /** 追加到 root 的样式 */
  style?: StyleProp<ViewStyle>;
  /** 覆盖角标定位，不改变容器布局 */
  badgeStyle?: StyleProp<ViewStyle>;
}

export function DevBadge({
  children,
  style,
  badgeStyle,
  ...restProps
}: DevBadgeProps) {
  if (!__DEV__) {
    return null;
  }

  return (
    <View style={[styles.root, style]} {...restProps}>
      {children}
      <View
        style={[styles.badge, children ? null : styles.badgeInline, badgeStyle]}
        testID="dev-badge-badge"
      >
        <Text style={styles.label}>DEV</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    backgroundColor: orange[400],
    borderRadius: 3,
    height: 14,
    justifyContent: 'center',
    paddingHorizontal: 3,
    position: 'absolute',
    right: -2,
    top: -2,
    zIndex: 1,
  },
  // 独立角标模式：转流内布局（relative 覆盖 absolute；right/top 置 undefined 覆盖掉
  // 角标模式的 -2 偏移，undefined 属性不会下发原生、等效未设置），
  // root 尺寸由角标本体在流内自然撑出
  badgeInline: {
    position: 'relative',
    right: undefined,
    top: undefined,
  },
  label: {
    color: colors.white.a100,
    fontSize: 8,
    fontWeight: '700',
    lineHeight: 10,
  },
  root: {
    overflow: 'visible',
  },
});
