/**
 * createRichTextViewRegistry — RichTextRenderer 默认 Registry 工厂。
 *
 * core 内部创建实例注册表：默认文本 + App 注入的 definitions。
 * 嵌套渲染复用宿主注册表，独立数据工具可按需 clone 现有注册表。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
import type { RteWidgetDefinitions } from '../core/context/RteDefinitionsContext';
import { WidgetRegistry } from '../core/registry/WidgetRegistry';
import { registerBuiltInViewers } from './registerBuiltInViewers';

export function createRichTextViewRegistry(
  source?: WidgetRegistry,
  definitions: RteWidgetDefinitions = [],
) {
  const registry = source?.clone() ?? new WidgetRegistry();

  definitions.forEach(definition => {
    if (!registry.getByKey(definition.key)) registry.register(definition);
  });

  registerBuiltInViewers(registry);
  return registry;
}

/** Reuse a host's capabilities, or extend a clone for a more complete local profile. */
export function resolveRichTextViewRegistry(
  definitions: RteWidgetDefinitions,
  parentRegistry?: WidgetRegistry,
) {
  if (
    parentRegistry &&
    definitions.every(definition => parentRegistry.getByKey(definition.key))
  ) {
    return parentRegistry;
  }
  return createRichTextViewRegistry(parentRegistry, definitions);
}
