/**
 * @description Maestro e2e 滚动锚点（测试专用设施）。
 *
 * 滚动锚点：容器在**滚动内容区**的最顶端 / 最底端各放一个哨兵视图（绝对定位、布局零占用），
 * 让滚动子流程（`.maestro/flows/subflows/scroll/scroll-to-top.yaml` / `scroll-to-bottom.yaml`）
 * 能用一个固定 id 定位「顶/底」，不必为每个屏幕、每个抽屉单独找边界元素：
 * - `scroll-anchor-top`    → 滚动内容区最上端
 * - `scroll-anchor-bottom` → 滚动内容区最下端
 *
 * ⚠️ **锚点只覆盖「内容区」，永远不含 footer**：
 * footer（`AppFooter` / 抽屉 `ResolvedFooter`）渲染在滚动容器**之外**（`ScreenFrame` 里
 * 与 `content(...)` 平级），是吸底常显视图——不需要、也无法通过滚动去够到它。
 * 因此 e2e 里点 footer 上的元素（如 `refund-confirm-btn`）要**直接 `tapOn`**，
 * 不要先 `scrollUntilVisible`：footer 已经可见，滚动是无效的一拍，
 * 更不要把底部锚点挪进 footer（那样 `scroll-to-bottom` 会变成「永远已可见」的空操作）。
 *
 * 屏幕层与抽屉层**共用同一组 id**（这是刻意的）：抽屉是浮层，弹出后它就盖在最上面，
 * Maestro 的滚动只作用于当前最顶层视图，因此天然滚到抽屉的锚点；抽屉关闭后最顶层
 * 让位给屏幕，同一条子流程又自动滚到屏幕的锚点。写流程时无需区分当前是屏幕还是抽屉。
 *
 * ## 落位规则：**两个锚点都排在最末位**
 *
 * 锚点是 `position: absolute`，位置由 `top: 0` / `bottom: 0` 决定，与它在 children 里的
 * **顺序无关** —— 顶部锚点排在末尾也照样贴在内容区最上端。既然如此，就一律排到末尾：
 *
 * - **不掺和索引**：`ScrollView` 的 `stickyHeaderIndices` 按 React 子节点计数（`[0]` = 第一个
 *   子节点）。锚点塞在首位会顶掉 index 0，消费方写的索引全部错位，还得再 +1 补偿回来；
 *   排在末尾则索引完全原样透传，容器侧无需任何补偿。
 * - **不掺和布局**：absolute 已脱离文档流，排头排尾都一样零占用。
 *
 * 由容器负责落位（不散落到各业务屏）：
 * - ScrollView 家族（`ScrollView` 的子节点直接就是内容区）→ **两个锚点都排在 children 末尾**：
 *   `ScreenContainer` / `FullScreenDrawer` / `DrawerBody`
 * - FlatList（`FlatListScreenContainer`）是**唯一例外**：见文件末尾「为什么 FlatList 不放末尾」。
 */
import { StyleSheet, View } from 'react-native';

/** 顶部锚点 testID（`scroll-to-top.yaml` 的默认目标） */
export const SCROLL_ANCHOR_TOP_TEST_ID = 'scroll-anchor-top';
/** 底部锚点 testID（`scroll-to-bottom.yaml` 的默认目标） */
export const SCROLL_ANCHOR_BOTTOM_TEST_ID = 'scroll-anchor-bottom';

/**
 * 滚动锚点哨兵视图，放在**滚动内容区**的顶端（top）/ 底端（bottom）。
 *
 * 与 footer 的边界：容器们（ScreenContainer / FlatListScreenContainer / DrawerBody /
 * FullScreenDrawer）都把它摆在滚动容器的 children 里；footer 由 `ScreenFrame` 渲染在滚动
 * 容器之外，天然不在锚点的覆盖范围里——见本文件头的「锚点只覆盖内容区」说明。
 *
 * **对布局零影响**：走 `position: absolute` 脱离文档流 —— 不占高度、不参与 flex/gap 分配、
 * 不影响 padding 视觉，等价于「没有这个节点」（iPhone/Android 视觉与埋点均无差异）。
 *
 * **位置与顺序无关**：`top: 0` / `bottom: 0` 相对滚动内容容器解析，所以本视图排在 children
 * 的最末位也照样贴内容区顶端/底端 —— 正是这点让「首尾各挂一个」的旧落位可以换成
 * 「两个都挂末尾」，从而不再挤压 `stickyHeaderIndices`。
 *
 * ⚠️ 必须**恒定渲染**（不要按任何条件增删）：虽然它在末尾、不占布局也不顶索引，但一旦
 * 增删，依赖于子节点数量的逻辑（抽屉/替换滚动器里手写的索引）仍可能漂移。
 */
export function ScrollAnchor({ variant }: { variant: 'top' | 'bottom' }) {
  return (
    <View
      // Android 原生层会把「无子视图、不影响布局」的节点折叠掉；禁止折叠才能稳定保留可测节点
      collapsable={false}
      // 哨兵一定排在内容最后 = 视觉最上层；它横跨整条内容宽度，绝不能吃掉任何一次点击
      pointerEvents="none"
      // top / bottom 相对滚动内容容器定位 —— 绝对定位同样能保证锚点随内容一起滚动
      style={[styles.base, variant === 'top' ? styles.top : styles.bottom]}
      testID={
        variant === 'top'
          ? SCROLL_ANCHOR_TOP_TEST_ID
          : SCROLL_ANCHOR_BOTTOM_TEST_ID
      }
    />
  );
}

const styles = StyleSheet.create({
  /**
   * 绝对定位 → 不占任何布局空间（不产生高度、不参与 gap/flex 分配）。
   * left/right 撑满内容宽度，`top`/`bottom` 由下方两条补齐。
   */
  base: {
    position: 'absolute',
    left: 0,
    right: 0,
    /**
     * 仍保留 1px **可测帧**而非 0：Maestro 的可见性判定要求元素宽高 > 0，
     * 0 尺寸节点会被判为「不可见」，`scrollUntilVisible` 随即超时失败。
     * 这 1px 只存在于该视图自身，外框布局完全不受影响（已脱离文档流），
     * 且已 `pointerEvents="none"`，不会拦走任何一个点击。
     */
    height: 1,
  },
  /** 顶部锚点：贴在滚动内容区最上端（与它在 children 里的位置无关） */
  top: { top: 0 },
  /** 底部锚点：贴在滚动内容区最下端（footer 吸底常显，不在其列） */
  bottom: { bottom: 0 },
});

/**
 * ## 为什么 FlatList 不放末尾（唯一例外）
 *
 * `FlatListScreenContainer` 的 `children` 不是 FlatList 的直接子节点：它被塞进
 * `ListHeaderComponent` / `ListFooterComponent`，而 VirtualizedList 会给这两个槽位**各自包一层
 * wrapper View**。RN 里 absolute 是相对**父级 View**解析的，不是相对整个滚动内容区：
 *
 * - 锚点在 ListHeader 里 → `top: 0` 解析到 header wrapper 顶部 ≈ 内容区顶部 ✅
 * - 顶部锚点若挪到 ListFooter → `top: 0` 会解析到 footer wrapper 顶部 = **内容区底部** ❌
 *
 * 所以 FlatList 只能维持「header 一个、footer 一个」。值得说明的是，这里**不存在**
 * ScreenContainer 那种索引漂移问题：FlatList 的 `stickyHeaderIndices` 是 **data 的行索引**，
 * 不含头尾组件，头尾怎么挂都不影响它。
 */
