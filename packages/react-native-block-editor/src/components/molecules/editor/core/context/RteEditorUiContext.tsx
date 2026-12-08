/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Host presentation slots for editor commands.
 */
import { createContext, useContext, useMemo } from 'react';
import type { ComponentType, PropsWithChildren } from 'react';

import type { EditorBlock, EditorTextLinkDraft } from '../../edit/types';
import type { RichTextNode } from '../../types';
import type { BlockInstance } from '../runtime/BlockInstance';
import type { TextControlsProps } from '../text/textControls';

export interface EditorLinkDrawerProps {
  draft: EditorTextLinkDraft;
  getRootBlockInstances: () => readonly BlockInstance<EditorBlock>[];
  onClose: () => void;
  onSubmit: (draft: EditorTextLinkDraft) => void;
  onRemove?: () => void;
  isEditing?: boolean;
  hideTextField?: boolean;
  visible: boolean;
}

export interface EditorColorDrawerProps {
  color: string;
  existingColor: string | null;
  recentColors: string[];
  onChangeColor: (color: string) => void;
  onClose: () => void;
  onRemove?: () => void;
  onSubmit: (color: string) => void;
  visible: boolean;
}

export type InsertBlockType = string;

export interface EditorInsertBlockDrawerProps {
  getRootBlockInstances: () => readonly BlockInstance<EditorBlock>[];
  onSelect: (type: InsertBlockType, node?: RichTextNode, ...additionalNodes: RichTextNode[]) => void;
  onClose: () => void;
  /** Call after dismissal to release the captured insertion target. */
  onClosed: () => void;
  visible: boolean;
}

export interface RteEditorUi {
  TextControls?: ComponentType<TextControlsProps>;
  LinkDrawer?: ComponentType<EditorLinkDrawerProps>;
  ColorDrawer?: ComponentType<EditorColorDrawerProps>;
  InsertBlockDrawer?: ComponentType<EditorInsertBlockDrawerProps>;
}

const RteEditorUiContext = createContext<RteEditorUi>({});

export function RteEditorUiProvider({
  value,
  children,
}: PropsWithChildren<{ value: RteEditorUi }>) {
  const parent = useRteEditorUi();
  const ui = useMemo(() => ({ ...parent, ...value }), [parent, value]);
  return <RteEditorUiContext.Provider value={ui}>{children}</RteEditorUiContext.Provider>;
}

export function useRteEditorUi() {
  return useContext(RteEditorUiContext);
}
