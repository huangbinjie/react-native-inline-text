/**
 * @author zhengzhu
 * @date 2026-09-24
 * @description flat-list 目录的共享常量。
 */

/**
 * FlatList 渲染窗口倍数（窗口 = 视口高度的倍数；`3` ≈ 前后各 1 屏缓冲）。
 *
 * RN 默认 `21`（前后各 ~10 屏），对本仓库的列表过于保守：分页列表每页 30 条，
 * 首屏还没滚到底就已经把几屏内容全挂上了。`3` 是屏幕内核
 * （`FlatListScreenContainer`）自建立起就在用的口径，现提为 flat-list 目录的统一默认，
 * 供 `AppFlatList` 注入。
 */
export const DEFAULT_FLAT_LIST_WINDOW_SIZE = 3;
