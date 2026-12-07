import { isString } from 'es-toolkit';
import { isArray } from 'es-toolkit/compat';
import type { RenderHTMLProps } from 'react-native-render-html';

import type { EditorBlock } from '../../edit/types';
import { escapeHtml, isRecord, sanitizeUrl } from '../../utils/common';
import { generateId } from '../../utils/random';
import type {
  InlineNodeAdapter,
  UnknownEditorBlock,
  VariableDefinitions,
  WidgetDefinition,
  WidgetHtmlSerializeContext,
  WidgetInsertDefinition,
  WidgetRaw,
  WidgetViewDefinition,
} from './types';

type RegisteredWidgetDefinition = WidgetDefinition<never, never>;
type RegisteredWidgetViewDefinition = WidgetViewDefinition & {
  wireTypes: readonly string[];
  builtin: boolean;
};

export type WidgetInsertOption = WidgetInsertDefinition<WidgetRaw> & {
  widgetKey: string;
  children?: WidgetInsertOption[];
};

export class WidgetRegistry {
  private readonly definitionsByKey = new Map<
    string,
    RegisteredWidgetDefinition
  >();
  private readonly definitionsByWireType = new Map<
    string,
    RegisteredWidgetDefinition[]
  >();
  private readonly viewDefinitionsByWireType = new Map<
    string,
    RegisteredWidgetViewDefinition[]
  >();
  private readonly inlineNodeAdapters: InlineNodeAdapter[] = [];
  private htmlRenderers: NonNullable<RenderHTMLProps['renderers']> = {};

  registerHtmlRenderers(
    renderers: NonNullable<RenderHTMLProps['renderers']>,
  ): void {
    this.htmlRenderers = { ...this.htmlRenderers, ...renderers };
  }

  getHtmlRenderers(): NonNullable<RenderHTMLProps['renderers']> {
    return this.htmlRenderers;
  }

  registerInlineNodeAdapter(adapter: InlineNodeAdapter): void {
    this.inlineNodeAdapters.push(adapter);
  }

  private matchesDefinition(
    definition: RegisteredWidgetDefinition,
    raw?: WidgetRaw,
  ): boolean {
    if (raw == null || !definition.matches) {
      return true;
    }

    try {
      return definition.matches(raw as never, this);
    } catch {
      // bodyJson comes from the web and may contain fields that do not satisfy
      // a widget's legacy type guard. Treat it as an unknown widget instead of
      // letting a defensive matcher crash editor initialization.
      return false;
    }
  }

  private matchesViewDefinition(
    definition: RegisteredWidgetViewDefinition,
    raw?: WidgetRaw,
  ): boolean {
    if (!definition.matches) {
      return true;
    }

    if (raw == null) {
      return false;
    }

    try {
      return definition.matches(raw, this);
    } catch {
      return false;
    }
  }

  register<TData, TRaw extends WidgetRaw>(
    definition: WidgetDefinition<TData, TRaw>,
  ): void {
    if (this.definitionsByKey.has(definition.key)) {
      throw new Error(`Duplicate widget key: ${definition.key}`);
    }

    const wireTypes = definition.wireTypes ?? [definition.wireType];
    for (const wireType of wireTypes) {
      const existingDefinitions = this.definitionsByWireType.get(wireType);
      if (
        existingDefinitions?.some(
          existing => !existing.matches || !definition.matches,
        )
      ) {
        throw new Error(`Duplicate bodyJson type: ${wireType}`);
      }
    }

    const registeredDefinition =
      definition as unknown as RegisteredWidgetDefinition;
    this.definitionsByKey.set(definition.key, registeredDefinition);
    wireTypes.forEach(wireType => {
      const definitions = this.definitionsByWireType.get(wireType) ?? [];
      this.definitionsByWireType.set(wireType, [
        ...definitions,
        registeredDefinition,
      ]);
    });

    this.htmlRenderers = { ...definition.htmlRenderers, ...this.htmlRenderers };

    const viewDefinitions = definition.view
      ? isArray(definition.view)
        ? definition.view
        : [definition.view]
      : [];
    viewDefinitions.forEach(viewDefinition =>
      this.registerInternalView(
        {
          ...viewDefinition,
          matches: viewDefinition.matches ?? (definition.matches as never),
        },
        wireTypes,
      ),
    );
  }

  /** @internal RTE builtins / definition adapters only. */
  registerInternalView(
    definition: WidgetViewDefinition,
    inheritedWireTypes?: readonly string[],
    builtin = false,
  ): void {
    const wireTypes =
      definition.wireTypes ??
      (definition.wireType ? [definition.wireType] : inheritedWireTypes);

    if (!wireTypes?.length) {
      throw new Error('View definition requires at least one bodyJson type');
    }

    for (const wireType of wireTypes) {
      const existingDefinitions = this.viewDefinitionsByWireType.get(wireType);
      if (
        existingDefinitions?.some(
          existing => !existing.matches || !definition.matches,
        )
      ) {
        throw new Error(`Duplicate viewer bodyJson type: ${wireType}`);
      }
    }

    const registeredDefinition = {
      ...definition,
      wireTypes,
      builtin,
    } satisfies RegisteredWidgetViewDefinition;

    wireTypes.forEach(wireType => {
      const definitions = this.viewDefinitionsByWireType.get(wireType) ?? [];
      this.viewDefinitionsByWireType.set(wireType, [
        ...definitions,
        registeredDefinition,
      ]);
    });
  }

  getByKey<TData = unknown, TRaw extends WidgetRaw = WidgetRaw>(
    key: string,
  ): WidgetDefinition<TData, TRaw> | undefined {
    return this.definitionsByKey.get(key) as
      | WidgetDefinition<TData, TRaw>
      | undefined;
  }

  getByWireType<TData = unknown, TRaw extends WidgetRaw = WidgetRaw>(
    wireType: string,
    raw?: TRaw,
  ): WidgetDefinition<TData, TRaw> | undefined {
    const definitions = this.definitionsByWireType.get(wireType) ?? [];
    const definition = definitions.find(item =>
      this.matchesDefinition(item, raw),
    );
    return definition as WidgetDefinition<TData, TRaw> | undefined;
  }

  getViewByWireType(
    wireType: string,
    raw?: WidgetRaw,
  ): WidgetViewDefinition | undefined {
    const exactDefinitions = this.viewDefinitionsByWireType.get(wireType) ?? [];
    const wildcardDefinitions = this.viewDefinitionsByWireType.get('*') ?? [];

    return [...wildcardDefinitions, ...exactDefinitions].find(definition =>
      this.matchesViewDefinition(definition, raw),
    );
  }

  getRegisteredViewWireTypes(): string[] {
    return [...this.viewDefinitionsByWireType.keys()].filter(
      wireType => wireType !== '*',
    );
  }

  hasBuiltinView(wireType: string, definition: WidgetViewDefinition): boolean {
    return (this.viewDefinitionsByWireType.get(wireType) ?? []).some(
      item =>
        item.builtin &&
        item.kind === definition.kind &&
        item.component === definition.component,
    );
  }

  hasRegisteredViewWireType(wireType: string): boolean {
    return this.viewDefinitionsByWireType.has(wireType);
  }

  getInsertOptions(): WidgetInsertOption[] {
    const options: WidgetInsertOption[] = [];

    this.definitionsByKey.forEach(definition => {
      const insertDefinitions = definition.insert
        ? isArray(definition.insert)
          ? definition.insert
          : [definition.insert]
        : [];

      insertDefinitions.forEach(insertDefinition => {
        const option = this.toInsertOption(definition.key, insertDefinition);
        if (__DEV__ || option.devOnly !== true) {
          options.push(option);
        }
      });
    });

    return options;
  }

  getInsertOption(key: string): WidgetInsertOption | undefined {
    const findOption = (
      options: WidgetInsertOption[],
    ): WidgetInsertOption | undefined => {
      for (const option of options) {
        if (option.key === key) {
          return option;
        }

        const child = findOption(option.children ?? []);
        if (child) {
          return child;
        }
      }

      return undefined;
    };

    return findOption(this.getInsertOptions());
  }

  private toInsertOption(
    widgetKey: string,
    definition: WidgetInsertDefinition<WidgetRaw>,
    inheritedDevOnly = false,
  ): WidgetInsertOption {
    const devOnly = definition.devOnly ?? inheritedDevOnly;

    return {
      ...definition,
      devOnly,
      children: definition.children
        ?.map(child => this.toInsertOption(widgetKey, child, devOnly))
        .filter(child => __DEV__ || child.devOnly !== true),
      widgetKey,
    };
  }

  createBlockFromInsert(
    key: string,
    sourceNode?: WidgetRaw,
  ): EditorBlock<unknown> | undefined {
    const option = this.getInsertOption(key);
    if (!option) {
      return undefined;
    }

    const definition = this.definitionsByKey.get(option.widgetKey);
    if (!definition) {
      return undefined;
    }

    const raw = sourceNode ?? option.sourceNode;
    if (!raw) {
      return undefined;
    }

    if (option.createBlock) {
      return option.createBlock(raw);
    }

    return {
      id: createWidgetBlockId(),
      widgetKey: definition.key,
      data: definition.decode(raw as never),
    };
  }

  clone(): WidgetRegistry {
    const clonedRegistry = new WidgetRegistry();
    this.definitionsByKey.forEach((definition, key) =>
      clonedRegistry.definitionsByKey.set(key, definition),
    );
    this.definitionsByWireType.forEach((definitions, wireType) =>
      clonedRegistry.definitionsByWireType.set(wireType, [...definitions]),
    );
    this.viewDefinitionsByWireType.forEach((definitions, wireType) =>
      clonedRegistry.viewDefinitionsByWireType.set(wireType, [...definitions]),
    );
    this.inlineNodeAdapters.forEach(adapter =>
      clonedRegistry.inlineNodeAdapters.push(adapter),
    );
    clonedRegistry.htmlRenderers = { ...this.htmlRenderers };
    return clonedRegistry;
  }

  /**
   * Serialize a complete editor document by dispatching each wire node to its
   * registered widget. The editor exposes this through ref.toHtml(); keeping
   * the dispatcher on the registry means custom widgets use the same registry
   * and recursion context as the editor itself.
   */
  serializeBodyJsonToHtml(
    bodyJson: unknown,
    _variableDefinitions: VariableDefinitions = {},
  ): string {
    let parsed: unknown = bodyJson;

    if (isString(bodyJson)) {
      try {
        parsed = JSON.parse(bodyJson);
      } catch {
        return '';
      }
    }

    if (!isRecord(parsed)) return '';

    const root = 'root' in parsed ? parsed.root : parsed;
    if (!isRecord(root) || root.type !== 'root' || !isArray(root.children)) {
      return '';
    }

    const context = {} as WidgetHtmlSerializeContext;

    context.serializeNode = (node: WidgetRaw) => {
      const type = isString(node.type) ? node.type : '';

      if (type === 'root') {
        return context.serializeChildren(node.children as WidgetRaw[]);
      }

      const inlineAdapter = this.inlineNodeAdapters.find(adapter => {
        try {
          return adapter.canHandle(node);
        } catch {
          return false;
        }
      });
      if (inlineAdapter) {
        return inlineAdapter.toHtml(node, context);
      }

      const definition = type ? this.getByWireType(type, node) : undefined;
      if (definition?.toHtml) {
        return definition.toHtml(node as never, context);
      }

      // Unknown containers remain lossless where possible; unknown leaves emit
      // no markup instead of allowing untrusted input to become HTML.
      return context.serializeChildren(
        node.children as WidgetRaw[] | undefined,
      );
    };
    context.serializeChildren = (children?: WidgetRaw[]) =>
      (children ?? []).map(child => context.serializeNode(child)).join('');
    context.escapeHtml = escapeHtml;
    context.sanitizeUrl = sanitizeUrl;
    context.serializeAttribute = (name, value) => {
      if (value === undefined || value === null || value === '') return '';
      return ` ${name}="${escapeHtml(String(value))}"`;
    };
    context.serializeStyle = style => {
      if (!isString(style) || !style.trim()) return '';
      return context.serializeAttribute('style', style.trim());
    };

    return context.serializeChildren(root.children as WidgetRaw[]);
  }
}

export function createWidgetBlockId(): string {
  return `widget-${generateId()}`;
}

export const decodeBlock = decodeGenericBlock;

/**
 * 新 Widget 协议的纯数据 decode 入口。
 * 这里不添加额外的业务判别字段；wire `type` 只在 registry decode 阶段使用。
 */
export function decodeGenericBlock(
  raw: WidgetRaw,
  registry: WidgetRegistry,
  createId: () => string = createWidgetBlockId,
): EditorBlock<unknown> {
  const toUnknownBlock = () => {
    const wireType = raw.type;

    return {
      id: createId(),
      widgetKey: 'unknown',
      data: {
        originalType: isString(wireType) ? wireType : '',
        raw,
      },
    } satisfies EditorBlock<unknown>;
  };

  try {
    const wireType = raw.type;
    const definition = isString(wireType)
      ? registry.getByWireType(wireType, raw)
      : undefined;

    if (!definition) {
      return toUnknownBlock();
    }

    return {
      id: createId(),
      widgetKey: definition.key,
      data: definition.decode(raw),
    } satisfies EditorBlock<unknown>;
  } catch (error) {
    // Remote bodyJson is untrusted input. A malformed custom widget must remain
    // editable as an unknown block instead of crashing editor initialization.
    console.warn(
      '[WidgetRegistry] Failed to decode widget; preserving raw node.',
      error,
    );
    return toUnknownBlock();
  }
}

export function encodeBlock<TData>(
  block: EditorBlock<TData>,
  registry: WidgetRegistry,
): WidgetRaw {
  if (block.widgetKey === 'unknown') {
    return (block as UnknownEditorBlock).data.raw;
  }

  const definition = registry.getByKey(block.widgetKey);
  if (!definition) {
    throw new Error(`Widget is not registered: ${block.widgetKey}`);
  }

  return definition.encode(block.data);
}
