/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Generic editor controls slot and text operation bridge.
 */
import type React from 'react';

import type { EditorTextFormatState } from "./inlineTextInputTypes";

import type {
  EditorBlock,
  EditorTextAlign,
  EditorTextBlockData,
  EditorTextLinkDraft,
  EditorTextSelectionRange,
  EditorTextStyle,
} from '../../edit/types';

export interface TextControlsSession {
  drawerSelectionRef: React.RefObject<EditorTextSelectionRange | null>;
  selectedTextSelection: EditorTextSelectionRange | null;
  enrichedStyleStates: Record<string, EditorTextFormatState>;
  postFocusTypingColorRef: React.MutableRefObject<string | undefined>;
  keepEditingTextOnDrawerBlurRef: React.MutableRefObject<boolean>;
  setLinkDrawerVisible: (value: boolean) => void;
  requestSelectedTextFocus: (options?: {
    preserveInputTextStyle?: boolean;
  }) => void;
}

export interface EditorTextToolbarProps {
  /**
   * 上下文尚无 focusedData 时的兜底数据（如 accessory 模式下的当前选中文本块）。
   * 传递通用 runs 数据；节点状态仅由外部控件解释。
   * 不使用 `BlockData` 额外携带的 `defaultStyle`（context 产出的 registryFocusedData
   * 仍是完整 BlockData）。
   */
  fallbackFocusedData?: EditorTextBlockData | null;
  /**
   * drawer 可见性状态和打开回调。
   * 主入口管理抽屉可见性（用于键盘处理），toolbar 读取并渲染按钮 active 状态。
   */
  isTypographyActive?: boolean;
  isColorActive?: boolean;
  isLinkActive?: boolean;
  onEditColor?: () => void;
  onEditLink?: () => void;
  onEditTypography?: () => void;
  /** collapsed caret 上尚未写入 runs 的下一次输入颜色。 */
  typingColorOverride?: string | null;
  mode: 'inline' | 'accessory';
  /**
   * accessory 模式下控制 toolbar 内容的显隐。
   * KeyboardStickyView 始终挂载（确保首次 keyboard 打开时已订阅 animated value），
   * 仅通过 visible 切换内容渲染。
   */
  visible?: boolean;
  /** 编辑器级操作：插入新块（由 EditorCommandsContext 提供） */
  onInsertBlock?: () => void;
  /** 编辑器级操作：在异步生成块后插入到调用时的位置。 */
  onInsertAsync?: (produce: () => Promise<EditorBlock[]>) => Promise<void>;
  /** Document-level reordering; omitted while a nested input is focused. */
  onMoveBlock?: (delta: -1 | 1) => void;
  canMoveBlockUp?: boolean;
  canMoveBlockDown?: boolean;
  /** 编辑器级操作：缩进（需要 updateBlocks，text block 专属） */
  /** 更新段落对齐和当前输入的默认样式。 */
}

export interface TextControlsHandle {
  toggleBold(): void;
  toggleItalic(): void;
  toggleUnderline(): void;
  toggleStrikethrough(): void;
  applyWholeBlockColor(color: string | undefined): void;
  applyColorSelectionAware(color: string | undefined): void;
  submitLink(draft: EditorTextLinkDraft): void;
}
export interface TextControlsProps {
  ref?: React.Ref<TextControlsHandle>;
  session: TextControlsSession;
  toolbar: EditorTextToolbarProps;
  uniformBlockStyle: EditorTextStyle;
  enrichedStyleState: EditorTextFormatState | null;
  visible: boolean;
  onClose(): void;
  onEditColor(): void;
  onIndent(delta: 1 | -1): void;
  onSelectAlign(align: EditorTextAlign): void;
}

export interface TextIndentContext {
  isEditingChildRegion: boolean;
  activeFocusedHandle:
    | import('../runtime/controllers').EditableRegionController
    | null
    | undefined;
  drawerSelectionRef: React.RefObject<EditorTextSelectionRange | null>;
  selectedTextBlock: import('../../edit/types').EditorTextBlock | null;
  getCurrentTextBlock(
    id: string,
  ): import('../../edit/types').EditorTextBlock | null | undefined;
  blocks: EditorBlock[];
  setHasChangesTrue(): void;
  updateBlocks: import('../context/EditorCommandsContext').EditorCommandsContextValue['updateBlocks'];
  activeEditingBlockId: string | null;
  selectedTextSelection: EditorTextSelectionRange | null;
  setBlockTextSelection(id: string, selection: EditorTextSelectionRange): void;
  getActiveInput():
    | import("./inlineTextInputTypes").EditorTextInputHandle
    | null;
  typographyDrawerVisible: boolean;
  colorDrawerVisible: boolean;
  linkDrawerVisible: boolean;
  blockRegistry: import('../context/EditorBlockRegistryContext').EditorBlockRegistryContextValue;
  setFocusRequestKey: React.Dispatch<React.SetStateAction<number>>;
}
