import type React from 'react';
import type { TextStyle } from 'react-native';
import type { RenderHTMLProps } from 'react-native-render-html';
import type { SvgProps } from 'react-native-svg';

import type {
  EditorBlock as CoreEditorBlock,
  EditorTextBlock,
  EditorTextBlockData,
  EditorTextLinkDraft,
  EditorTextRun,
  EditorTextStyle,
} from '../../edit/types';
import type {
  RenderBlockNodes,
  RenderInlineNodes,
  RichTextLinkPayload,
  RichTextLinkTarget,
  RichTextNode,
  RichTextRenderContext,
} from '../../types';
import type { BlockCapabilities } from '../context/EditorBlockRegistryContext';
import type { BlockInstance } from '../runtime/BlockInstance';
import type { EditableRegionInstance } from '../runtime/EditableRegionInstance';
import type { EditorCommands } from '../runtime/controllers';
import type {
  WidgetResize,
  WidgetSelectionMenu,
} from '../selection-menu/types';
import type { WidgetRegistry } from './WidgetRegistry';

/** Inline widget data uses the same decode/encode contract as block data. */
export interface InlineWidgetData {
  runs: EditorTextRun[];
  sourceNode: RichTextNode;
}

export interface WidgetDecodeContext {
  parentNode: RichTextNode;
  /** Optional presentation baseline for read-only runs; never persisted. */
  style?: EditorTextStyle;
  link?: EditorTextLinkDraft | null;
  containers?: EditorTextRun['inlineContainers'];
  decode(
    node: RichTextNode,
    parentNode?: RichTextNode,
    link?: EditorTextLinkDraft | null,
    containers?: EditorTextRun['inlineContainers'],
  ): EditorTextRun[];
}

/** The injected text node set owns document shapes; the core owns text regions. */
export interface TextBlockRules {
  Controls?: React.ComponentType<
    import('../text/textControls').TextControlsProps
  >;
  LinkDrawer?: React.ComponentType<
    import('../text/drawers/EditorLinkDrawer').EditorLinkDrawerProps & {
      getRootBlockInstances: () => readonly BlockInstance<CoreEditorBlock>[];
    }
  >;
  Scope?: React.ComponentType<{ children: React.ReactNode }>;
  native?: {
    toHtml(data: EditorTextBlockData): string;
    parseHtml(
      html: string,
      style: EditorTextStyle,
      previousRuns?: readonly EditorTextRun[],
      currentData?: EditorTextBlockData,
    ): Pick<EditorTextBlockData, 'runs' | 'text'> &
      Partial<EditorTextBlockData>;
    inputStyle(data: EditorTextBlockData): EditorTextStyle;
    clearFormatting?(
      data: EditorTextBlockData,
      selection: import('../../edit/types').EditorTextSelectionRange | null,
    ): EditorTextBlockData;
    indent?(
      controller: import('../runtime/controllers').EditableRegionController,
      delta: 1 | -1,
    ): void;
    htmlStyle?: import("../text/inlineTextInputTypes").EditorTextElementStyles;
  };
  indent?(
    context: import('../text/textControls').TextIndentContext,
    delta: 1 | -1,
  ): void;
  decode(node: RichTextNode, registry: WidgetRegistry): EditorBlock[];
  encode(blocks: EditorTextBlock[], registry?: WidgetRegistry): RichTextNode[];
  canRender(node: RichTextNode, registry: WidgetRegistry): boolean;
  wrap(nodes: RichTextNode[]): RichTextNode;
  unwrap(nodes: RichTextNode[]): RichTextNode[];
  paste?: {
    parseHtml(
      html: string,
      style: EditorTextStyle,
    ): {
      blocks: EditorBlock[];
      hasMedia: boolean;
      isInlineOnly: boolean;
    };
    fallbackText(html: string, style: EditorTextStyle): EditorBlock;
  };
  isEmptyPlaceholder?(block: EditorTextBlock): boolean;
  isEmptyDraft?(bodyJson: string | null | undefined): boolean;
  fallbackHtml?(value: unknown, plainText?: string | null): string;
}

export interface PickedMediaAsset {
  fileName?: string;
  uri: string;
  type?: string;
  width?: number;
  height?: number;
}

export type WidgetRaw = Record<string, unknown>;
export interface VariableDefinition {
  defaultBold?: boolean;
  value: string;
  display: string;
  href?: string;
}

export type VariableDefinitions = Record<string, VariableDefinition>;

export interface InlineNodeAdapter {
  canHandle: (node: WidgetRaw) => boolean;
  toHtml: (node: WidgetRaw, context: WidgetHtmlSerializeContext) => string;
}
export type WidgetChangeKind = 'none' | 'text';
export type WidgetSelectionRange = { start: number; end: number };

/**
 * Context passed to a widget-owned HTML serializer.
 *
 * The dispatcher owns recursion and shared safety helpers; a widget owns the
 * markup for its own wire node. Keeping this context small prevents custom
 * widgets from reaching into the editor implementation or duplicating URL/
 * attribute escaping rules.
 */
export interface WidgetHtmlSerializeContext {
  serializeNode(node: WidgetRaw): string;
  serializeChildren(children?: WidgetRaw[]): string;
  serializeAttribute(name: string, value: unknown): string;
  serializeStyle(style: unknown): string;
  escapeHtml(value: string): string;
  sanitizeUrl(value: string): string;
}

export type EditorBlock<TData = unknown> = CoreEditorBlock<TData>;

export interface UnknownEditorBlock extends EditorBlock<{
  originalType: string;
  raw: WidgetRaw;
}> {
  widgetKey: 'unknown';
}

export interface EditableRegionDefinition {
  regionId: string;
  path: readonly (string | number)[];
  capabilities: BlockCapabilities;
  surface: 'text' | 'media' | 'custom';
}

export interface WidgetDataAccess<TData> {
  getData(): TData | undefined;
  updateData(
    updater: (current: TData) => TData,
    options?: WidgetChangeOptions,
  ): boolean;
}

export interface WidgetChangeOptions {
  coalesce?: WidgetChangeKind;
  skipHistory?: boolean;
}

export interface WidgetRuntimeContext {
  blockId: string;
  widgetKey: string;
  commands?: EditorCommands;
  registerPrepareSave(handler: () => void | Promise<void>): () => void;
  attachChildRuntime(runtime: WidgetRuntimeContext): () => void;
  prepareSave(): Promise<void>;
  createRegion<TSelection = unknown>(
    regionId: string,
    path: readonly (string | number)[],
  ): EditableRegionInstance<TSelection>;
  getRegion(regionId: string): EditableRegionInstance<unknown> | undefined;
}

export type WidgetInputContent =
  | { kind: 'nodes'; nodes: RichTextNode[] }
  | { kind: 'bodyJson'; bodyJson: string }
  | { kind: 'runs'; runs: EditorTextRun[]; style?: EditorTextStyle }
  | { kind: 'html'; html: string; style?: EditorTextStyle };

export interface WidgetInputValue {
  nodes: RichTextNode[];
  bodyJson: string;
  runs: EditorTextRun[];
  html: string;
}

export interface WidgetInputOptions {
  content: WidgetInputContent;
  /** Optional host-provided background for active nested text inputs. */
  editingTextBackgroundColor?: string | null;
  instanceId?: string;
  onChange(
    value: WidgetInputValue,
    options: WidgetChangeOptions & { coalesce: WidgetChangeKind },
  ): void;
}

export interface WidgetInsertDefinition<TRaw extends WidgetRaw = WidgetRaw> {
  key: string;
  group?: string;
  order?: number;
  label: string;
  description: string;
  icon: React.FC<SvgProps>;
  sourceNode?: TRaw;
  devOnly?: boolean;
  selectAfterInsert?: boolean;
  children?: readonly WidgetInsertDefinition<TRaw>[];
  createBlock?(sourceNode: TRaw): EditorBlock<unknown>;
  /** Optional widget-owned configuration UI. Confirmation inserts nodes as one operation. */
  renderInsertDrawer?(props: {
    visible: boolean;
    getRootBlockInstances?: () => readonly BlockInstance<CoreEditorBlock>[];
    onClose(): void;
    onClosed(): void;
    onSubmit(sourceNode: TRaw, ...additionalNodes: TRaw[]): void;
  }): React.ReactNode;
}

export interface WidgetProps<TData> extends WidgetDataAccess<TData> {
  data: TData;
  isSelected: boolean;
  runtime: WidgetRuntimeContext;
}

export type WidgetViewKind = 'block' | 'hidden' | 'inline' | 'transparent';

export interface WidgetViewProps {
  context: RichTextRenderContext;
  isLast: boolean;
  node: RichTextNode;
  nodeKey: string;
  currentBlock?: BlockInstance<RichTextNode> | BlockInstance<EditorBlock>;
  renderBlockNodes?: RenderBlockNodes;
  renderInlineNodes?: RenderInlineNodes;
}

/**
 * View 注册与 Edit component 分开建索引：同一个 wire type 在 Edit 中可能被
 * decode 成统一 text block，在 View 中仍需要 paragraph / heading / list 各自渲染。
 */
export interface WidgetViewDefinition {
  component?: React.ComponentType<WidgetViewProps>;
  kind: WidgetViewKind;
  /** Decorator containers can resolve to empty independently of their source JSON. */
  isDecorator?: boolean;
  matches?(raw: WidgetRaw, registry: WidgetRegistry): boolean;
  wireType?: string;
  wireTypes?: readonly string[];
}

export interface WidgetHostContext {
  isEditing: boolean;
  host: {
    onChangeSelection?: (
      regionId: string,
      selection: WidgetSelectionRange,
    ) => void;
    onIndent?: (delta: 1 | -1) => void;
    onPaste?: (regionId: string, event: unknown) => void;
    onSelect: (blockId: string, focusedRegionId?: string) => void;
    onStopEditing?: (regionId: string) => void;
  };
  values: {
    defaultTextStyle?: TextStyle;
    editingTextBackgroundColor?: string | null;
  };
}

export interface WidgetDefinition<
  TData = unknown,
  TRaw extends WidgetRaw = WidgetRaw,
> {
  key: string;
  wireType: string;
  wireTypes?: readonly string[];
  /** Shared layout and editing classification; defaults to a block. */
  kind?:
    | WidgetViewKind
    | ((raw: TRaw, registry: WidgetRegistry) => WidgetViewKind);
  matches?(raw: TRaw, registry: WidgetRegistry): boolean;
  decode(raw: TRaw, context?: WidgetDecodeContext): TData;
  encode(data: TData): TRaw;
  component?: React.ComponentType<WidgetProps<TData>>;
  textBlocks?: TextBlockRules;
  /** Optional declarative selection menu; stays out of serialized content. */
  selectionMenu?: WidgetSelectionMenu<TData>;
  selectionControls?: (
    context: import('../selection-menu/types').WidgetMenuContext<TData>,
  ) => import('../selection-menu/types').WidgetSelectionControls;
  /** Edit-only resize of the widget's visible bounds. */
  resize?: WidgetResize<TData>;
  /** Optional native read-only projection, indexed independently from Edit. */
  view?: WidgetViewDefinition | readonly WidgetViewDefinition[];
  /** Resolve a displayed link, or return null to keep it non-interactive. */
  resolveLinkTarget?(payload: RichTextLinkPayload): RichTextLinkTarget | null;
  htmlRenderers?: RenderHTMLProps['renderers'];
  /** Optional bodyJson → HTML export owned by this widget. */
  toHtml?(node: TRaw, context: WidgetHtmlSerializeContext): string;
  insert?:
    | WidgetInsertDefinition<TRaw>
    | readonly WidgetInsertDefinition<TRaw>[];
}
