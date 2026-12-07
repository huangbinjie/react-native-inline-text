import type { EditorTextInputHandle } from "../text/inlineTextInputTypes";

import type { EditorTextSelectionRange } from '../../edit/types';
import type { EditorInputDocument } from '../text/inlineTextInputTypes';
import type { SurfaceRuntime } from './SurfaceRuntime';

export class EnrichedTextSurface implements SurfaceRuntime<EditorTextSelectionRange> {
  private attached = false;
  private generation = 0;
  private selection: EditorTextSelectionRange | null = null;
  private pendingFrame: number | null = null;

  private inputRef: React.RefObject<EditorTextInputHandle | null>;

  constructor(inputRef: React.RefObject<EditorTextInputHandle | null>) {
    this.inputRef = inputRef;
  }

  updateInputRef(
    inputRef: React.RefObject<EditorTextInputHandle | null>,
  ): void {
    this.inputRef = inputRef;
  }

  attach(): void {
    this.attached = true;
    this.generation += 1;
  }

  detach(): void {
    this.attached = false;
    this.generation += 1;
    if (this.pendingFrame !== null) {
      cancelAnimationFrame(this.pendingFrame);
      this.pendingFrame = null;
    }
  }

  focus(): void {
    this.getInput()?.focus();
  }

  focusLater(): void {
    this.schedule(() => this.getInput()?.focus());
  }

  blur(): void {
    this.getInput()?.blur();
  }

  getSelection(): EditorTextSelectionRange | null {
    return this.selection;
  }

  setSelection(selection: EditorTextSelectionRange): void {
    this.selection = selection;
    this.getInput()?.setSelection(selection);
  }

  updateSelection(selection: EditorTextSelectionRange): void {
    this.selection = selection;
  }

  replaceDocument(
    ...args: Parameters<EditorTextInputHandle['replaceDocument']>
  ): void {
    this.getInput()?.replaceDocument(...args);
  }

  replaceDocumentLater(
    document: EditorInputDocument,
    selection: EditorTextSelectionRange,
  ): void {
    this.schedule(() => {
      this.selection = selection;
      this.replaceDocument(document, selection);
    });
  }

  setCaretFromPoint(x: number, y: number): void {
    this.getInput()?.setCaretFromPoint(x, y);
  }

  setCaretFromPointLater(x: number, y: number): void {
    this.schedule(() => this.getInput()?.setCaretFromPoint(x, y));
  }

  toggleBold(): void {
    this.getInput()?.toggleBold();
  }

  toggleItalic(): void {
    this.getInput()?.toggleItalic();
  }

  toggleStrikethrough(): void {
    this.getInput()?.toggleStrikeThrough();
  }

  toggleUnderline(): void {
    this.getInput()?.toggleUnderline();
  }

  toggleSubscript(): void {
    this.getInput()?.toggleSubscript();
  }

  toggleSuperscript(): void {
    this.getInput()?.toggleSuperscript();
  }

  setTextAlignment(align: 'left' | 'center' | 'right'): void {
    this.getInput()?.setTextAlignment(align);
  }

  setTypingColor(color: string): void {
    this.getInput()?.setTypingColor(color);
  }

  restoreSelectionLater(selection: EditorTextSelectionRange): void {
    this.schedule(() => this.setSelection(selection));
  }

  private schedule(callback: () => void): void {
    if (this.pendingFrame !== null) {
      cancelAnimationFrame(this.pendingFrame);
    }

    const generation = this.generation;
    this.pendingFrame = requestAnimationFrame(() => {
      if (!this.attached || this.generation !== generation) {
        this.pendingFrame = null;
        return;
      }
      callback();
      this.pendingFrame = null;
    });
  }

  private getInput(): EditorTextInputHandle | null {
    return this.attached ? this.inputRef.current : null;
  }
}
