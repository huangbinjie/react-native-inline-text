/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text formatting commands, composed by behavior over one region session.
 */
import type { EditorTypographyPresetId } from "./EditorTypographyDrawer";
import type { EditorTextFormatState } from "../../editor/core/text/inlineTextInputTypes";
import type { EditorTextSelectionRange } from "../../editor/edit/types";
import type { EditorTextLinkDraft } from "../../editor/edit/types";

import type { AnyEditorBlock } from './textFormatHelpers';
import { useTextBlockStyles } from './useTextBlockStyles';
import { useTextColors } from './useTextColors';
import { useTextFormatSession } from './useTextFormatSession';
import { useTextLink } from './useTextLink';
import { useTextNodeHeading } from './useTextNodeHeading';
import { useTextNodeList } from './useTextNodeList';

export interface UseTypographyDrawerHandlersArgs {
  drawerSelectionRef: React.RefObject<EditorTextSelectionRange | null>;
  selectedTextSelection: EditorTextSelectionRange | null;
  enrichedStyleStates: Record<string, EditorTextFormatState>;
  blocks: AnyEditorBlock[];
  getBlocks: () => AnyEditorBlock[];
  postFocusTypingColorRef: React.MutableRefObject<string | undefined>;
  keepEditingTextOnDrawerBlurRef: React.MutableRefObject<boolean>;
  setLinkDrawerVisible: (value: boolean) => void;
  requestSelectedTextFocus: (options?: {
    preserveInputTextStyle?: boolean;
  }) => void;
  updateBlocks: (
    updater: (current: AnyEditorBlock[]) => AnyEditorBlock[],
    options?: {
      skipHistory?: boolean;
      historyPrevOverride?: AnyEditorBlock[];
    },
  ) => void;
  setHasChangesTrue: () => void;
}

export interface TypographyDrawerHandlers {
  handleSelectTypographyPreset: (preset: EditorTypographyPresetId) => void;
  handleSelectTypographyFontFamily: (fontFamily: string) => void;
  handleSelectTypographyFontSize: (fontSize: number) => void;
  handleTypographyToggleBold: () => void;
  handleTypographyToggleItalic: () => void;
  handleTypographyToggleStrikethrough: () => void;
  handleTypographyToggleUnderline: () => void;
  handleToggleTypographyBulletList: () => void;
  handleToggleTypographyNumberList: () => void;
  handleToggleTypographyQuote: () => void;
  applyColor: (color: string | undefined) => void;
  applyWholeBlockColor: (color: string | undefined) => void;
  /** color 抽屉 submit/remove：range → 区间涂色；collapsed → typing color */
  applyColorSelectionAware: (color: string | undefined) => void;
  /** link 抽屉 submit */
  handleSubmitLink: (nextDraft: EditorTextLinkDraft) => void;
}
export function useTypographyDrawerHandlers(
  args: UseTypographyDrawerHandlersArgs,
): TypographyDrawerHandlers {
  const session = useTextFormatSession(args);
  const styles = useTextBlockStyles(session);
  const heading = useTextNodeHeading(
    session,
    styles.handleSelectTypographyFontSize,
  );
  const list = useTextNodeList(session);
  const colors = useTextColors(session, styles);
  const link = useTextLink(session);
  return {
    handleSelectTypographyPreset: heading.handleSelectTypographyPreset,
    handleSelectTypographyFontFamily: styles.handleSelectTypographyFontFamily,
    handleSelectTypographyFontSize: styles.handleSelectTypographyFontSize,
    handleTypographyToggleBold: styles.handleTypographyToggleBold,
    handleTypographyToggleItalic: styles.handleTypographyToggleItalic,
    handleTypographyToggleStrikethrough:
      styles.handleTypographyToggleStrikethrough,
    handleTypographyToggleUnderline: styles.handleTypographyToggleUnderline,
    handleToggleTypographyBulletList: list.handleToggleTypographyBulletList,
    handleToggleTypographyNumberList: list.handleToggleTypographyNumberList,
    handleToggleTypographyQuote: heading.handleToggleTypographyQuote,
    applyColor: colors.applyColor,
    applyWholeBlockColor: colors.applyWholeBlockColor,
    applyColorSelectionAware: colors.applyColorSelectionAware,
    handleSubmitLink: link.handleSubmitLink,
  };
}
