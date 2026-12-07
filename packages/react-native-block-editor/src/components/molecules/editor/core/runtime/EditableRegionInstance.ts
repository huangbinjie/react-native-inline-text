import type { SurfaceRuntime } from './SurfaceRuntime';

export class EditableRegionInstance<TSelection = unknown> {
  private surface: SurfaceRuntime<TSelection> | null = null;
  private focused = false;
  private disposed = false;
  private currentPath: readonly (string | number)[];

  constructor(
    readonly blockId: string,
    readonly regionId: string,
    path: readonly (string | number)[],
  ) {
    this.currentPath = path;
  }

  get path(): readonly (string | number)[] {
    return this.currentPath;
  }

  updatePath(path: readonly (string | number)[]): void {
    if (this.disposed) return;
    this.currentPath = path;
  }

  attachSurface(surface: SurfaceRuntime<TSelection>): void {
    if (this.disposed) {
      throw new Error(
        `Editable region is disposed: ${this.blockId}/${this.regionId}`,
      );
    }
    this.surface?.detach();
    this.surface = surface;
    surface.attach();
  }

  detachSurface(): void {
    this.surface?.detach();
    this.surface = null;
  }

  focus(): void {
    if (this.disposed) return;
    this.focused = true;
    this.surface?.focus();
  }

  blur(): void {
    if (this.disposed) return;
    this.focused = false;
    this.surface?.blur();
  }

  getSelection(): TSelection | null {
    return this.surface?.getSelection() ?? null;
  }

  setSelection(selection: TSelection): void {
    if (this.disposed) return;
    this.surface?.setSelection(selection);
  }

  updateSelection(selection: TSelection): void {
    if (this.disposed) return;
    this.surface?.updateSelection?.(selection);
  }

  isFocused(): boolean {
    return !this.disposed && this.focused;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.focused = false;
    this.detachSurface();
  }
}
