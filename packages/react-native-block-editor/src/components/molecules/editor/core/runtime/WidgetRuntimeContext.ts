import type { WidgetRuntimeContext } from '../registry/types';
import { EditableRegionInstance } from './EditableRegionInstance';
import type { EditorCommands } from './controllers';

export class WidgetRuntimeContextImpl implements WidgetRuntimeContext {
  private readonly regions = new Map<string, EditableRegionInstance<unknown>>();
  private readonly childRuntimes = new Map<string, WidgetRuntimeContextImpl>();
  private disposed = false;

  get isDisposed(): boolean {
    return this.disposed;
  }
  private readonly saveHandlers = new Set<() => void | Promise<void>>();
  registerPrepareSave(handler: () => void | Promise<void>): () => void {
    this.saveHandlers.add(handler);
    return () => this.saveHandlers.delete(handler);
  }

  attachChildRuntime(runtime: WidgetRuntimeContext): () => void {
    const child = runtime as WidgetRuntimeContextImpl;
    this.childRuntimes.set(child.blockId, child);
    return () => {
      if (this.childRuntimes.get(child.blockId) === child)
        this.childRuntimes.delete(child.blockId);
    };
  }

  async prepareSave(): Promise<void> {
    if (this.disposed) return;
    for (const child of this.childRuntimes.values()) await child.prepareSave();
    for (const handler of this.saveHandlers) {
      if (this.disposed) return;
      await handler();
    }
  }

  constructor(
    readonly blockId: string,
    readonly widgetKey: string,
    readonly commands?: EditorCommands,
  ) {}

  createRegion<TSelection = unknown>(
    regionId: string,
    path: readonly (string | number)[],
  ): EditableRegionInstance<TSelection> {
    if (this.disposed) {
      throw new Error(`Widget runtime is disposed: ${this.blockId}`);
    }

    const existing = this.regions.get(regionId);
    if (existing) {
      existing.updatePath(path);
      return existing as unknown as EditableRegionInstance<TSelection>;
    }

    const region = new EditableRegionInstance<TSelection>(
      this.blockId,
      regionId,
      path,
    );
    this.regions.set(
      regionId,
      region as unknown as EditableRegionInstance<unknown>,
    );
    return region;
  }

  getRegion(regionId: string): EditableRegionInstance<unknown> | undefined {
    if (this.disposed) return undefined;
    return this.regions.get(regionId);
  }

  containsRegion(regionId: string): boolean {
    if (this.disposed) return false;
    return (
      // Text controllers register under their block id; their runtime-local
      // surface slot is named "main". Both identities belong to this runtime.
      this.blockId === regionId ||
      this.regions.has(regionId) ||
      [...this.childRuntimes.values()].some(child =>
        child.containsRegion(regionId),
      )
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.childRuntimes.forEach(runtime => runtime.dispose());
    this.childRuntimes.clear();
    this.regions.forEach(region => region.dispose());
    this.regions.clear();
    this.saveHandlers.clear();
  }
}
