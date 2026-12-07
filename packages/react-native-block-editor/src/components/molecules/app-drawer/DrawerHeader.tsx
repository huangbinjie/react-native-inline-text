/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description AppDrawer 头部区域（自 AppDrawer.tsx 拆出，行为不变）：自定义 `header` 插槽优先，
 *              否则渲染自动头部——可选下边框的容器 + 共享 DrawerHeaderRow 内容行。
 *              外层包一层 `onTouchStart={Keyboard.dismiss}`：头部任意位置触摸即收起键盘。
 *              （FullScreenDrawer 的头部是导航头样式（白底 + 顶部安全区 + 高度自撑），形态不同，未复用本组件。）
 */
import { type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { colors, sizes } from "../../../themes/appTheme";

import { DrawerHeaderRow } from './DrawerHeaderRow';

export interface DrawerHeaderProps {
  /** 自定义头部插槽（优先级高于 title；传了则完全替代自动头部内容） */
  header?: ReactNode;
  /** 头部左侧插槽（标题居中布局的左槽位，默认占位 width=24） */
  headerLeft?: ReactNode;
  /** 自定义中央标题内容（如 HeaderTitle 的 title+meta 组合），优先于 title 文本 */
  headerTitle?: ReactNode;
  /** 标题文本（headerTitle 缺省时使用） */
  title?: string;
  /** 关闭回调（透传内容行，存在时按 showCloseButton 决定是否渲染关闭按钮） */
  onClose?: () => void;
  /** 是否在头部显示关闭按钮（默认 true） */
  showCloseButton?: boolean;
  /** 头部图标颜色 */
  headerIconColor?: string;
  /** 是否显示头部下边框 */
  showHeaderBorder?: boolean;
  /** 头部下边框颜色（默认 colors.shades[200]） */
  headerBorderColor?: string;
}

export function DrawerHeader({
  header,
  headerLeft,
  headerTitle,
  title,
  onClose,
  showCloseButton,
  headerIconColor,
  showHeaderBorder,
  headerBorderColor,
}: DrawerHeaderProps) {
  return (
    <View onTouchStart={Keyboard.dismiss}>
      {/* 自动头部 */}
      {header || (
        <View
          style={[
            styles.header,
            Boolean(headerLeft) && styles.headerWithLeadingAction,
            showHeaderBorder && {
              borderBottomColor: headerBorderColor ?? colors.shades[200],
              borderBottomWidth: 1,
            },
          ]}
        >
          <DrawerHeaderRow
            headerLeft={headerLeft}
            headerTitle={headerTitle}
            title={title}
            onClose={onClose}
            showCloseButton={showCloseButton}
            headerIconColor={headerIconColor}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    justifyContent: 'space-between',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: sizes.sm,
    paddingStart: sizes.md,
    paddingEnd: sizes.md,
    // minHeight 而非 height：headerTitle 组合内容（如 HeaderTitle 的 title+meta 两行）
    // 自动撑开，固定高度会裁剪第二行
    minHeight: 48,
  },
  headerWithLeadingAction: {
    // Match AppHeader's back-button inset without moving the close button or body.
    paddingStart: sizes.sm,
  },
});
