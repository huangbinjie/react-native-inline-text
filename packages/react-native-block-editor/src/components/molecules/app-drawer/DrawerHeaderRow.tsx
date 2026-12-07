/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description 抽屉自动头部的内容行（AppDrawer / FullScreenDrawer 共享）：左槽位 +
 *              **完全居中**的标题区 + 右关闭按钮。两个抽屉此前各写一份同构实现。
 *
 *              标题居中的实现要点：左右各留固定宽 `DRAWER_HEADER_SIDE_WIDTH`（对齐
 *              AppIconButton `size="sm"` 的 24）占位，中间区 `flex:1` + `alignItems:center`
 *              ——不能靠 `textAlign`（Typography 不透传 style.textAlign，且长标题
 *              scroll/截断行为不同）。有界中央区保证 headerTitle（title+meta 两行组合）
 *              与长 title 都不会溢出或被压缩截断。
 *
 *              两个抽屉的差异在**外层容器**（AppDrawer 是 padding + 可选下边框；
 *              FullScreenDrawer 是白底 + 顶部安全区 paddingTop），故本组件只出内容行。
 */
import { type ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { CloseLineIcon } from "../../atoms/icons/CloseLineIcon";
import { AppIconButton } from "../../atoms/ui/AppIconButton";
import { Typography } from "../../atoms/ui/Typography";

/** 头部左右槽位宽度：对齐 AppIconButton size="sm"（24），保证标题左右对称居中 */
export const DRAWER_HEADER_SIDE_WIDTH = 24;

export interface DrawerHeaderRowProps {
  /** 左槽位内容（如 StackDrawer 的返回按钮）；不传统一渲染固定宽占位 */
  headerLeft?: ReactNode;
  /** 自定义中央标题内容（如 HeaderTitle 的 title+meta 组合），优先于 title 文本 */
  headerTitle?: ReactNode;
  /** 标题文本（headerTitle 缺省时使用） */
  title?: string;
  /** 关闭回调；存在时按 showCloseButton 决定是否渲染右侧关闭按钮 */
  onClose?: () => void;
  /** 是否显示关闭按钮（默认 true）。为 false 时右槽位渲染占位保持对称 */
  showCloseButton?: boolean;
  /** 关闭按钮图标颜色 */
  headerIconColor?: string;
  /** 内容行附加样式（如外层已是 padding 容器时传 flex:1 撑满） */
  style?: StyleProp<ViewStyle>;
}

export function DrawerHeaderRow({
  headerLeft,
  headerTitle,
  title,
  onClose,
  showCloseButton = true,
  headerIconColor,
  style,
}: DrawerHeaderRowProps) {
  const showClose = Boolean(onClose) && showCloseButton;

  return (
    <View style={[styles.headerInner, style]}>
      {headerLeft ?? <View style={styles.headerSide} />}
      <View style={styles.headerTitleWrap}>
        {headerTitle ?? (
          <Typography variant="h6" numberOfLines={1} align="center">
            {title}
          </Typography>
        )}
      </View>
      {showClose ? (
        <AppIconButton
          icon={CloseLineIcon}
          onPress={onClose}
          iconColor={headerIconColor}
          iconSize={24}
          size="sm"
          testID="app-drawer-close-btn"
          hitSlop={{ top: 12, bottom: 12, left: 30, right: 12 }}
        />
      ) : (
        <View style={styles.headerSide} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerSide: {
    width: DRAWER_HEADER_SIDE_WIDTH,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
});
