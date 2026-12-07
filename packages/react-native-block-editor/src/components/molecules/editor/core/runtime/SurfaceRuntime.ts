export interface SurfaceRuntime<TSelection = unknown> {
  attach(): void;
  detach(): void;
  focus(): void;
  blur(): void;
  getSelection(): TSelection | null;
  setSelection(selection: TSelection): void;
  updateSelection?(selection: TSelection): void;
}
