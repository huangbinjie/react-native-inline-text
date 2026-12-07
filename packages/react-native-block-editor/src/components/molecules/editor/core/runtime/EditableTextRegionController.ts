import type React from 'react';

import { DEFAULT_EDITOR_TEXT_STYLE } from "../text/constants";
import type {
  EditorInputDocument,
  EditorTextFormatState,
  EditorTextInputHandle,
} from "../text/inlineTextInputTypes";
import {
  applyStyleToTextRuns,
  removeLinkFromTextRuns,
} from "../text/text-runs";

import type {
  EditorTextSelectionRange,
  EditorTextStyle,
} from '../../edit/types';
import type {
  BlockCapabilities,
  BlockData,
  EditableRegionController,
  EditorBlockRegistryActions,
} from '../context/EditorBlockRegistryContext';
import { EditableRegionInstance } from './EditableRegionInstance';
import { EnrichedTextSurface } from './EnrichedTextSurface';
import type { EditableRegionCommands } from './controllers';

export interface EditableTextRegionStrategy {
  getData(): BlockData;
  onPersist(data: Partial<BlockData>): void;
  onFocus(): void;
  onBlur(blockId: string): void;
  onIndent?(delta: 1 | -1): void;
  onSelectionChange?(
    blockId: string,
    selection: EditorTextSelectionRange,
  ): void;
  onStyleStateChange?(blockId: string, state: EditorTextFormatState): void;
  commands: EditableRegionCommands;
}

export interface EditableTextRegionControllerOptions {
  blockId: string;
  handleType?: string;
  capabilities: BlockCapabilities;
  defaultTextStyle: EditorTextStyle;
  externalInputRef?: React.RefObject<EditorTextInputHandle | null>;
  region?: EditableRegionInstance<EditorTextSelectionRange>;
  registry: EditorBlockRegistryActions;
  strategy: EditableTextRegionStrategy;
  onInputTextStyleChange?: (style: EditorTextStyle) => void;
}

export class EditableTextRegionController implements EditableRegionController {
  readonly id: string;
  readonly internalInputRef: React.MutableRefObject<EditorTextInputHandle | null> =
    {
      current: null,
    };
  private externalInputRef: React.RefObject<EditorTextInputHandle | null> | null;
  readonly internalSelectionRef: React.MutableRefObject<EditorTextSelectionRange | null> =
    {
      current: null,
    };
  readonly enrichedStateRef: React.MutableRefObject<EditorTextFormatState | null> =
    {
      current: null,
    };
  readonly skipNextSelectionPushRef: React.MutableRefObject<boolean> = {
    current: false,
  };
  readonly textSurface: EnrichedTextSurface;
  readonly editableRegion: EditableRegionInstance<EditorTextSelectionRange>;

  private strategy: EditableTextRegionStrategy;
  private capabilitiesState: BlockCapabilities;
  private registry: EditorBlockRegistryActions;
  private readonly onInputTextStyleChange?: (style: EditorTextStyle) => void;
  private inputTextStyle: EditorTextStyle;
  private attached = false;

  constructor({
    blockId,
    capabilities,
    defaultTextStyle,
    externalInputRef,
    handleType = 'text',
    onInputTextStyleChange,
    region,
    registry,
    strategy,
  }: EditableTextRegionControllerOptions) {
    this.id = blockId;
    this.capabilitiesState = capabilities;
    this.strategy = strategy;
    this.registry = registry;
    this.onInputTextStyleChange = onInputTextStyleChange;
    this.inputTextStyle = defaultTextStyle;
    this.externalInputRef = externalInputRef ?? null;
    this.textSurface = new EnrichedTextSurface(this.resolvedInputRef);
    this.editableRegion =
      region ??
      new EditableRegionInstance<EditorTextSelectionRange>(blockId, 'main', []);
    this.type = handleType;
  }

  readonly type: string;

  get resolvedInputRef(): React.RefObject<EditorTextInputHandle | null> {
    return this.externalInputRef ?? this.internalInputRef;
  }

  update({
    capabilities,
    externalInputRef,
    registry,
    strategy,
  }: Pick<
    EditableTextRegionControllerOptions,
    'capabilities' | 'registry' | 'strategy'
  > & {
    externalInputRef?: React.RefObject<EditorTextInputHandle | null> | null;
  }): void {
    this.capabilitiesState = capabilities;
    this.registry = registry;
    this.strategy = strategy;
    if (externalInputRef !== undefined) {
      this.externalInputRef = externalInputRef;
      this.textSurface.updateInputRef(this.resolvedInputRef);
    }
  }

  get ref(): React.RefObject<EditorTextInputHandle | null> {
    return this.resolvedInputRef;
  }

  getData(): BlockData {
    return this.strategy.getData();
  }

  updateData(patch: Partial<BlockData>): void {
    this.strategy.onPersist(patch);
  }

  getSelection(): EditorTextSelectionRange | null {
    return (
      this.editableRegion.getSelection() ?? this.internalSelectionRef.current
    );
  }

  setSelection(selection: EditorTextSelectionRange): void {
    this.internalSelectionRef.current = selection;
    this.editableRegion.setSelection(selection);
  }

  persist(nextData: Partial<BlockData>): void {
    this.strategy.onPersist(nextData);
    this.registry.pushData(this.id, this.getData(), this);
  }

  get commands(): EditableRegionCommands {
    return this.strategy.commands;
  }

  get capabilities(): BlockCapabilities {
    return this.capabilitiesState;
  }

  getNativeInput(): EditorTextInputHandle | null {
    return this.resolvedInputRef.current;
  }

  focus(): void {
    this.textSurface.focus();
  }

  replaceDocument(
    ...args: Parameters<EditorTextInputHandle['replaceDocument']>
  ): void {
    this.textSurface.replaceDocument(...args);
  }

  setCaretFromPoint(x: number, y: number): void {
    this.textSurface.setCaretFromPoint(x, y);
  }

  replaceDocumentLater(
    document: EditorInputDocument,
    selection: EditorTextSelectionRange,
  ): void {
    this.textSurface.replaceDocumentLater(document, selection);
  }

  toggleBold(): void {
    this.textSurface.toggleBold();
  }

  toggleItalic(): void {
    this.textSurface.toggleItalic();
  }

  toggleStrikethrough(): void {
    this.textSurface.toggleStrikethrough();
  }

  toggleUnderline(): void {
    this.textSurface.toggleUnderline();
  }

  toggleSubscript(): void {
    this.textSurface.toggleSubscript();
  }

  toggleSuperscript(): void {
    this.textSurface.toggleSuperscript();
  }

  setTextAlignment(align: 'left' | 'center' | 'right'): void {
    const currentData = this.getData();

    this.strategy.onPersist({
      style: { ...currentData.style, align },
    });
    this.registry.pushData(this.id, this.getData(), this);
    this.textSurface.setTextAlignment(align);
  }

  setTypingColor(color: string): void {
    this.textSurface.setTypingColor(color);
  }

  indent(delta: 1 | -1): void {
    if (this.strategy.onIndent) this.strategy.onIndent(delta);
    else
      this.registry.widgetRegistry
        .getByKey('text')
        ?.textBlocks?.native?.indent?.(this, delta);
  }

  clearFormatting(): void {
    // Toolbar 点击可能先让 native input blur；优先使用最近一次 selection-change
    // 快照，避免 surface selection 已被清空时误判为 collapsed（进而清整段并把
    // caret 放到文本末尾）。
    const selection = this.internalSelectionRef.current ?? this.getSelection();
    const data = this.getData();
    const isCollapsed = !selection || selection.start === selection.end;
    const targetRange = isCollapsed
      ? { end: data.text.length, start: 0 }
      : selection;

    const clearedBlockStyle: EditorTextStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      align: data.style.align,
    };

    const nextRuns = applyStyleToTextRuns(
      data.runs,
      targetRange,
      style =>
        isCollapsed
          ? {
              ...clearedBlockStyle,
            }
          : {
              ...style,
              bold: false,
              italic: false,
              underline: false,
              strikethrough: false,
              subscript: false,
              superscript: false,
              color: undefined,
              fontSize: data.style.fontSize,
              fontFamily: data.style.fontFamily,
              lineHeight: data.style.lineHeight,
              size: data.style.size,
            },
      false,
    );
    const unlinkedRuns = removeLinkFromTextRuns(nextRuns, targetRange);
    const nextData = this.registry.widgetRegistry
      .getByKey('text')
      ?.textBlocks?.native?.clearFormatting?.(data, selection) ?? {
      ...data,
      appliedInlineStyle: undefined,
      runs: unlinkedRuns,
      style: isCollapsed ? clearedBlockStyle : data.style,
    };

    this.persist(nextData);
    if (isCollapsed) this.setInputTextStyle(nextData.style);
    const caret = isCollapsed
      ? Math.min(selection?.start ?? data.text.length, data.text.length)
      : Math.min(targetRange.end, data.text.length);
    // setValue 会重建 native text storage 并重置选区，必须在 setValue 之后恢复 caret。
    const nextSelection = { end: caret, start: caret };
    this.textSurface.replaceDocument(nextData, nextSelection);
    this.setSelection(nextSelection);
    this.registry.pushSelection(this.id, nextSelection, this);
  }

  setInputTextStyle(style: EditorTextStyle): void {
    this.inputTextStyle = style;
    this.onInputTextStyleChange?.(style);
  }

  getInputTextStyle(): EditorTextStyle {
    return this.inputTextStyle;
  }

  handleFocus(): void {
    this.strategy.onFocus();
    this.registry.pushData(this.id, this.getData(), this);
    if (this.skipNextSelectionPushRef.current) {
      this.skipNextSelectionPushRef.current = false;
    } else {
      this.registry.pushSelection(
        this.id,
        this.internalSelectionRef.current ?? { end: 0, start: 0 },
        this,
      );
    }
  }

  handleBlur(): void {
    this.strategy.onBlur(this.id);
  }

  handleChangeStyleState(id: string, state: EditorTextFormatState): void {
    if (this.registry.focusedId !== id) return;
    this.enrichedStateRef.current = state;
    this.strategy.onStyleStateChange?.(id, state);
    this.registry.pushEnrichedState(id, state, this);
  }

  handleChangeSelection(id: string, selection: EditorTextSelectionRange): void {
    if (this.registry.focusedId !== id) return;
    this.internalSelectionRef.current = selection;
    this.editableRegion.updateSelection(selection);
    this.registry.pushSelection(id, selection, this);
    this.strategy.onSelectionChange?.(id, selection);
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    this.editableRegion.attachSurface(this.textSurface);
    this.registry.register(this);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    this.registry.unregister(this);
    this.editableRegion.detachSurface();
  }

  dispose(): void {
    this.detach();
    this.textSurface.detach();
    this.editableRegion.dispose();
  }

  get skipNextSelectionPush(): React.MutableRefObject<boolean> {
    return this.skipNextSelectionPushRef;
  }
}
