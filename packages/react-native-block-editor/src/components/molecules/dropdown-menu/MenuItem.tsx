/**
 * @author zhengzhu
 * @date 2026-09-20
 * @description DropdownMenu 的菜单项视觉块（menu / drawer 两种模式共用）：action 项（图标槽 /
 *              标题·描述 / 自定义内容 / 尾部插槽）、静态 header·footer 行、分割线，
 *              从 DropdownMenu.tsx 拆出，行为不变。
 *
 *              纯展示：交互（点击后收起、键盘优先收起）经回调上抛给主组件，行偏移经
 *              `onItemLayout` 上报主组件（展开时定位选中项用）；本组件不持有状态。
 *
 *              接口等待 loading（对齐 web @bosinc/shared MenuItem：等待期该项
 *              `disabled || loading`、行尾 marginLeft:auto 渲染 16px CircularProgress）：
 *              App 同位在行尾固定 20×20 槽渲染 16px 通用 Loading，替代原 trailing 内容、
 *              行高恒 36 不抖动（size="small" 是 24×24 会撑高行，禁用，2026-10-26）；
 *              整行禁点；content 自定义模式不注入（web 自定义 label 亦直接短路）。
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Loading } from "../../atoms/Loading";
import { AppDivider } from "../../atoms/ui/AppDivider";
import { AppPressable } from "../../atoms/ui/AppPressable";
import { Typography } from "../../atoms/ui/Typography";
import { text } from "../../../themes/designTheme";

import { LOADING_SPINNER_SIZE } from './constants';
import { withDangerIconColor } from './iconColor';
import { dropdownMenuStyles as styles } from './styles';
import type { DropdownMenuActionItem, DropdownMenuItem } from './types';

/** 行尾插槽（loading 之外的分支）：无 trailing 不渲染，不引入空节点 */
function TrailingSlot({ trailing }: { trailing?: ReactNode }) {
  if (!trailing) {
    return null;
  }

  return <View style={styles.trailingSlot}>{trailing}</View>;
}

export interface MenuItemProps {
  /** 菜单项；null 与 kind:'divider' 同义，都渲染分割线 */
  item: DropdownMenuItem | null;
  /** 行号（列表静态，index 稳定）：menu 模式记录 onLayout 行偏移时用 */
  index: number;
  /** 渲染模式：drawer 不挂 onLayout、走抽屉行内边距，与 menu 模式互不影响 */
  mode: 'drawer' | 'menu';
  /** 列表内任一 item 带 icon：所有 action 项统一预留图标槽，标题左对齐 */
  showIconSlot: boolean;
  /** item 标题默认行数（item.numberOfLines 优先） */
  itemNumberOfLines: number;
  /** 接口等待中：行尾渲染 spinner（替代 trailing）并整行禁点（主组件按 id/index 键下发） */
  loading?: boolean;
  /** 点击 action 项（收起菜单 / 键盘优先收起的编排在主组件） */
  onItemPress: (item: DropdownMenuActionItem) => void;
  /**
   * 行布局上报（仅 menu 模式挂 onLayout）：行 y 相对滚动内容，主组件据此在展开时
   * 定位选中项。行 onLayout 到达即回调，不做时机猜测（见 DropdownMenu.handleItemLayout）。
   */
  onItemLayout?: (index: number, y: number) => void;
}

export function MenuItem({
  item,
  index,
  mode,
  showIconSlot,
  itemNumberOfLines,
  loading = false,
  onItemPress,
  onItemLayout,
}: MenuItemProps) {
  if (item === null || item.kind === 'divider') {
    return (
      <AppDivider
        style={[
          styles.divider,
          mode === 'drawer' ? styles.drawerDivider : null,
          item?.style,
        ]}
      />
    );
  }

  if (item.kind === 'header' || item.kind === 'footer') {
    return (
      <View
        style={[
          styles.staticItem,
          mode === 'drawer' ? styles.drawerStaticItem : null,
        ]}
      >
        {item.content}
      </View>
    );
  }

  const isDisabled = item.disabled || loading;
  return (
    <AppPressable
      onPress={() => onItemPress(item)}
      testID={item.testID}
      onLayout={
        mode === 'menu'
          ? e => {
              onItemLayout?.(index, e.nativeEvent.layout.y);
            }
          : undefined
      }
      disabled={isDisabled}
      style={[
        styles.itemPressable,
        item.content ? styles.itemPressableCustom : null,
        item.description ? styles.itemPressableWithDescription : null,
        mode === 'drawer' ? styles.drawerItemPressable : null,
        isDisabled ? styles.disabledItem : null,
        item.style,
      ]}
    >
      {showIconSlot && item.reserveIconSlot !== false && (
        <View style={styles.iconSlot}>
          {item.tone === 'danger'
            ? withDangerIconColor(item.icon)
            : (item.icon ?? null)}
        </View>
      )}
      {item.content ? (
        <View style={styles.customContentWrapper}>{item.content}</View>
      ) : (
        <>
          <View style={styles.copyWrapper}>
            <Typography
              numberOfLines={item.numberOfLines ?? itemNumberOfLines}
              style={[
                styles.itemTitle,
                item.tone === 'danger' ? styles.dangerTitle : null,
                // 选中行标题加粗（2026-11-06 用户口径「文案有粗细之分」）：
                // 选中态由「行首 icon + 加粗」表达，不使用整行底色/绿色 pill
                item.selected ? styles.itemTitleSelected : null,
              ]}
            >
              {item.title}
            </Typography>

            {item.description ? (
              <Typography
                color={text.secondary}
                numberOfLines={3}
                style={styles.itemDescription}
              >
                {item.description}
              </Typography>
            ) : null}
          </View>

          {loading ? (
            // 接口等待 spinner：对齐 web MenuItem 行尾 16px CircularProgress。
            // 槽位固定 20×20（loadingTrailing），spinner 内缩居中、行高恒 36——
            // 禁止改用 size="small"（Paper 自绘实现 small 实际渲染 24×24，会把行
            // 从 36 撑到 40，loading 开始/结束整条菜单抖动，2026-10-26 真机反馈）
            <Loading
              size={LOADING_SPINNER_SIZE}
              style={styles.loadingTrailing}
            />
          ) : (
            <TrailingSlot trailing={item.trailing} />
          )}
        </>
      )}
    </AppPressable>
  );
}
