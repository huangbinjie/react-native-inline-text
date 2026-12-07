/**
 * EditorBlockStyleActionsContext — 段落级（整块）样式操作上下文。
 *
 * 区别于 EditorCommandsContext（块 CRUD）和 EditableRegionController 的
 * inline methods（`toggleBold/Italic/...`，针对 native typingAttributes
 * 或选中区间 runs 的 inline 操作），本 context 专门承载 **整段（whole-block）**
 * 的 BIUS / Color 操作 —— 与 Format 抽屉语义完全同源。
 *
 * ## 为什么独立 context
 * - toolbar 折叠 caret 模式（用户没圈选具体文案）的 BIUS / Color 点击
 *   现在改为段落级语义（与 Format 抽屉一致），而原 `handle?.toggleBold?.()`
 *   走的是 inline / typingAttributes 路径。
 * - Format 抽屉已有这些段落级方法（`handleTypographyToggleBold` /
 *   `applyWholeBlockColor` 等），它们在 useTypographyDrawerHandlers 内部
 *   生成，局限于 RichTextEditor 主组件。toolbar 与 Format 抽屉是兄弟节点，
 *   不便通过 props 直接传递；通过 context 注入是最自然的解耦方式。
 *
 * ## 与 colorDrawerSourceRef 的关系
 * toolbar collapsed 点 Color 时复用 `handleOpenColorDrawerFromTypography`
 * —— 它会设 `colorDrawerSourceRef='format'`,submit/remove 自动走整段涂色
 * 分支。无需引入新的 source 状态。
 *
 * ## 空实现兜底
 * 当 toolbar 在非聚焦文本块（如 image/video cursor）时仍渲染，本 context
 * 的方法都会因 selectedTextBlock 为 null 被 RichTextEditor 拦截（在
 * useTypographyDrawerHandlers 内部 early return），但 toolbar 仍要稳妥调用,
 * 所以这里也提供 null 兜底（消费方安全访问）。
 */
import React, { createContext, useContext } from 'react';

export interface EditorBlockStyleActions {
  /**
   * 整段切换 Bold（写 React state 的 block.style + 所有 runs +
   * appliedInlineStyle,反推 native textStorage）。与 Format 抽屉点 B 同源。
   * 仅 collapsed caret / 无 selection 时调用才有段落级语义；range selection
   * 仍走原 inline `handle?.toggleBold?.()`。
   */
  toggleBlockBold: () => void;
  toggleBlockItalic: () => void;
  toggleBlockUnderline: () => void;
  toggleBlockStrikethrough: () => void;
  /**
   * 打开段落级 Color Drawer（与 Format 抽屉点 A 同源：初始色读 block.style.color,
   * submit/remove 走整段涂色路径）。
   */
  openBlockColorDrawer: () => void;
}

const EditorBlockStyleActionsContext =
  createContext<EditorBlockStyleActions | null>(null);

export function EditorBlockStyleActionsProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: EditorBlockStyleActions;
}) {
  return (
    <EditorBlockStyleActionsContext.Provider value={value}>
      {children}
    </EditorBlockStyleActionsContext.Provider>
  );
}

/**
 * 读取段落级样式操作。
 *
 * 返回值可空：若上层未提供 Provider（理论上 RichTextEditor 总会提供），
 * 消费方需做 null-safe 调用。
 */
export function useBlockStyleActions(): EditorBlockStyleActions | null {
  return useContext(EditorBlockStyleActionsContext);
}
