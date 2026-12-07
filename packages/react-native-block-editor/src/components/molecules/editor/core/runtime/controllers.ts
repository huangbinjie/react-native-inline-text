import type React from 'react';

import type {
  EditorInputDocument,
  EditorTextInputHandle,
} from "../text/inlineTextInputTypes";

import type { EditorBlock, EditorTextSelectionRange } from '../../edit/types';
import type { BlockInsertionOptions } from '../../edit/utils/block-insertion';
import type {
  BlockCapabilities,
  BlockData,
} from '../context/EditorBlockRegistryContext';

export interface EditorCommands {
  deleteBlock(blockId: string): void;
  moveBlock(blockId: string, delta: number): void;
  indentBlock?(blockId: string, delta: 1 | -1): void;
}

/** A captured position in a block container; drawers must retain this owner. */
export interface ContentInsertionTarget {
  insertBlocks(blocks: EditorBlock[], options?: BlockInsertionOptions): void;
  restoreFocus(): void;
  /** Reconnect the saved position after history has rebuilt a child document. */
  restoreFocusAfterHistory(): void;
}

/** Input regions may format content without exposing document reordering. */
export type EditableRegionCommands = Omit<EditorCommands, 'moveBlock'> &
  Partial<Pick<EditorCommands, 'moveBlock'>> & {
    captureInsertionTarget?: (
      selection: EditorTextSelectionRange | null,
    ) => ContentInsertionTarget | null;
  };

export interface EditableRegionController {
  id: string;
  type: string;
  ref: React.RefObject<EditorTextInputHandle | null> | null;
  getData(): BlockData;
  getSelection(): EditorTextSelectionRange | null;
  setSelection(selection: EditorTextSelectionRange): void;
  persist(nextData: Partial<BlockData>): void;
  updateData?(patch: Partial<BlockData>): void;
  commands: EditableRegionCommands;
  capabilities: BlockCapabilities;

  getNativeInput?(): EditorTextInputHandle | null;
  focus?(): void;
  blur?(): void;
  restoreContentFocus?(
    position: number,
    selection: EditorTextSelectionRange | null,
  ): void;
  replaceDocument?: EditorTextInputHandle['replaceDocument'];
  setCaretFromPoint?(x: number, y: number): void;
  replaceDocumentLater?(
    document: EditorInputDocument,
    selection: EditorTextSelectionRange,
  ): void;
  skipNextSelectionPush?: React.RefObject<boolean>;

  toggleBold?(): void;
  toggleItalic?(): void;
  toggleStrikethrough?(): void;
  toggleUnderline?(): void;
  toggleSubscript?(): void;
  toggleSuperscript?(): void;
  setTextAlignment?(align: 'left' | 'center' | 'right'): void;
  setTypingColor?(color: string): void;
  indent?(delta: 1 | -1): void;
  clearFormatting?(): void;
}
