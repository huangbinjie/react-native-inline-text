/**
 * @author zhengzhu
 * @date 2026-10-29
 * @description 抽屉「标题头 → 底部分割线 + 内容顶距」默认策略单源（pure function，零依赖组件）。
 *
 *              用户口径（2026-10-29，反复出现后固化）：**没有 title 的路由/抽屉，头部行
 *              之下不画分割线、内容区顶部也不留间距**——孤立的边线 + 多余 16pt 顶距是
 *              「无 title」形态的视觉 bug（先例：Post Settings BuyTogether 空标题路由、
 *              Waitlist Customize 子屏、AppDrawer 无 title 抽屉）。本文件是这条策略的
 *              唯一推导点，四个宿主共用，禁止再在宿主内各自重写布尔表达式：
 *
 *              | 宿主                       | 消费方式                                                     |
 *              | -------------------------- | ------------------------------------------------------------ |
 *              | `AppDrawer`                | `headerVisible` → DrawerBody 顶距；`headerBorder` → DrawerHeader |
 *              | `FullScreenDrawer`         | `headerVisible` → 头部行渲染/顶部安全区归属；`headerBorder` → 下边框；`contentTopGap` → 内核 contentStyle 顶距 |
 *              | `FullScreenStackDrawer`    | `headerVisible` → StackDrawerHeaderProvider（子屏 autoTop）；`headerBorder` → 传给 FullScreenDrawer |
 *              | `StackDrawer`              | `headerVisible` → StackDrawerHeaderProvider（子屏 autoTop）   |
 *
 *              判定语义：**自定义 `header` 节点存在**（Boolean 语义，null/undefined/false/
 *              空串均视为无）**或标题为非空字符串**即「有标题头」；空串标题（消费方把
 *              过长名称映射为 `''`、全名下沉内容区的形态）视同无标题——头部行本身是否
 *              仍渲染（stack 壳「back 必须在」）是宿主职责，本策略只管分割线与顶距。
 */
import type { ReactNode } from 'react';

import { sizes } from "../../../themes/appTheme";

export interface DrawerHeaderPolicyInput {
  /** 已解析的标题（AppDrawer/FullScreenDrawer 的 string，stack 变体为路由解析后的 string | undefined）；空串视同无标题 */
  title?: ReactNode;
  /** 已解析的自定义头插槽；Boolean 语义判定（null/undefined/false 视为无） */
  header?: ReactNode;
  /** 调用方是否想要头部下边框（缺省 false；最终还受 headerVisible 门控） */
  showHeaderBorder?: boolean;
}

export interface DrawerHeaderPolicy {
  /** 是否有实际标题头（非空标题或自定义 header）——内容顶距与安全区归属的判定基准 */
  headerVisible: boolean;
  /** 头部下边框是否绘制 = showHeaderBorder && headerVisible（无标题头必无边线，铁律） */
  headerBorder: boolean;
  /** 内容区顶部间距 = headerVisible ? sizes.md : 0（AppDrawer body / FullScreenDrawer contentStyle 同值） */
  contentTopGap: number;
}

/** 标题是否有实际内容：空串视同无（Boolean('') === false 的显式表达，兼容 ReactNode 标题） */
const hasTitleContent = (title: ReactNode | undefined): boolean =>
  typeof title === 'string' ? title.length > 0 : Boolean(title);

export function resolveDrawerHeaderPolicy({
  title,
  header,
  showHeaderBorder,
}: DrawerHeaderPolicyInput): DrawerHeaderPolicy {
  const headerVisible = hasTitleContent(title) || Boolean(header);
  return {
    headerVisible,
    headerBorder: Boolean(showHeaderBorder) && headerVisible,
    contentTopGap: headerVisible ? sizes.md : 0,
  };
}
