/**
 * @author zhengzhu
 * @date 2026-09-24
 * @description 通用 `FlatList`：把仓库反复书写的默认值收口一次，消费方只写业务 props。
 *
 *              ## 收口了哪些默认
 *              - `windowSize: 3`（`DEFAULT_FLAT_LIST_WINDOW_SIZE`）——RN 默认 21 对本仓库
 *                的分页列表过于保守（每页 30 条，首屏未滚到底就已挂上几屏）
 *              - `keyboardShouldPersistTaps: 'handled'`——列表里有可点元素时键盘不吞点击
 *                （仓库既有口径，逐处书写易漏）
 *
 *              两者都可被消费方显式覆盖（`...props` 在后）。
 *              纵向滚动条保留 RN 默认 true，仅需要隐藏时传 false。
 *
 *              ## 与 `FlatListScreenContainer` 的分工
 *              本组件是**裸列表**：只管 FlatList 本身，不含屏幕边距 / 下拉刷新 / footer 注入 /
 *              回顶 / 行注入等屏幕级能力。那些属于屏幕宿主（`screen-frame/FlatListScreenContainer`
 *              ，它内部也用本组件渲染列表）。抽屉内、表单内、卡片内的列表直接用本组件。
 *
 *              ⚠️ 仍是「FlatList 是唯一滚动容器」铁律的载体：不要在 ScrollView 里再嵌一个
 *              （会告警且 windowing 失效）。
 */
import type { Ref } from 'react';
import { FlatList, type FlatListProps } from 'react-native';

import { DEFAULT_FLAT_LIST_WINDOW_SIZE } from './flatListConstants';

export interface AppFlatListProps<T> extends FlatListProps<T> {
  /** 列表实例（`scrollToOffset` / `scrollToIndex` 等命令式能力）；RN 的 `FlatListProps` 不含它，故显式声明 */
  ref?: Ref<FlatList<T>>;
}

export function AppFlatList<T>({
  windowSize = DEFAULT_FLAT_LIST_WINDOW_SIZE,
  keyboardShouldPersistTaps = 'handled',
  ...props
}: AppFlatListProps<T>) {
  return (
    <FlatList<T>
      windowSize={windowSize}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      {...props}
    />
  );
}
