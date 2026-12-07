/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Register the document root protocol; visible nodes are supplied externally.
 */
import type { WidgetRegistry } from '../core/registry/WidgetRegistry';
import type { WidgetViewDefinition } from '../core/registry/types';

export function registerBuiltInViewers(registry: WidgetRegistry): void {
  const root: WidgetViewDefinition = { kind: 'transparent', wireType: 'root' };
  if (!registry.hasBuiltinView('root', root))
    registry.registerInternalView(root, undefined, true);
}
