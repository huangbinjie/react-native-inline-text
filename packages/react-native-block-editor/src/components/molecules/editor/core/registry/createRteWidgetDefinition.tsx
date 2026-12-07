/**
 * createRteWidgetDefinition — 外部 Widget 的统一公开定义入口。
 *
 * component 自行按 mode 组织实现；decode/encode、导出和菜单由组件声明。
 * core 提供实际需要的上下文和能力。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
import React from 'react';
import { View } from 'react-native';

import type { RichTextNode } from '../../types';
import { withBlockAlignment } from '../selection-menu/blockAlignmentMenu';
import { getDefaultSelectionMenu } from '../selection-menu/defaultMenu';
import { resolveResizeLength } from '../selection-menu/resizeDimensions';
import {
  WIDGET_RESIZE_DIRECTION,
  type WidgetBlockAlignment,
  type WidgetMenuContext,
  type WidgetMenuItem,
  type WidgetResize,
  type WidgetResizeFrameLayout,
  type WidgetResizeSize,
  type WidgetSelectionControls,
} from '../selection-menu/types';
import {
  createWidgetDecodeContext,
  decodeDefaultInlineWidget,
} from '../text/inlineTextCodec';
import type { WidgetDecodeContext } from './types';
import type {
  WidgetDefinition,
  WidgetInsertDefinition,
  WidgetViewDefinition,
} from './types';

export interface RteBusinessWidgetData {
  sourceNode: RichTextNode;
}

type ResizeLayoutOptions = Pick<
  WidgetResize<unknown>,
  'direction' | 'minWidth'
>;

type DefaultWidgetResize<TData> = ResizeLayoutOptions & {
  alignment?: WidgetBlockAlignment<TData>;
};

type ResizeFields = Pick<RichTextNode, 'width' | 'height' | 'position'>;

type CustomWidgetResize<TData> = Omit<WidgetResize<TData>, 'getLayout'> &
  Partial<Pick<WidgetResize<TData>, 'getLayout'>> & {
    /** Map nonstandard stored fields before the default layout resolves them. */
    readSize?(node: RichTextNode): ResizeFields;
  };

function getDefaultResizeLayout(
  node: ResizeFields,
  contentWidth: number,
  { direction, minWidth = 0 }: ResizeLayoutOptions,
  basis: Partial<WidgetResizeSize>,
): WidgetResizeFrameLayout {
  const width = resolveResizeLength(node.width, basis.width) ?? contentWidth;
  const visibleWidth = Math.min(contentWidth, Math.max(minWidth, width));
  const position =
    node.position || (visibleWidth === contentWidth ? 'center' : 'left');
  let alignSelf: WidgetResizeFrameLayout['alignSelf'] = 'center';
  if (position === 'left' || position === 'float-left')
    alignSelf = 'flex-start';
  if (position === 'right' || position === 'float-right')
    alignSelf = 'flex-end';
  const height =
    direction === WIDGET_RESIZE_DIRECTION.HORIZONTAL
      ? undefined
      : resolveResizeLength(node.height, basis.height);
  return {
    width: visibleWidth,
    alignSelf,
    ...(height === undefined ? {} : { height }),
  };
}

interface RteWidgetDefinitionOptions<TData = RteBusinessWidgetData> {
  decode?: (raw: RichTextNode, context: WidgetDecodeContext) => TData;
  encode?: (data: TData) => RichTextNode;
  insert?:
    | WidgetInsertDefinition<RichTextNode>
    | readonly WidgetInsertDefinition<RichTextNode>[];
  key: string;
  wireType: string;
  wireTypes?: readonly string[];
  matches?: (
    raw: RichTextNode,
    registry: import('./WidgetRegistry').WidgetRegistry,
  ) => boolean;
  kind?: WidgetDefinition<TData, RichTextNode>['kind'];
  /** Defaults to true for external block widgets; native text/table nodes may opt out. */
  isDecorator?: boolean;
  selectionMenu?: (
    context: WidgetMenuContext<TData>,
  ) => readonly WidgetMenuItem[];
  selectionControls?: (
    context: WidgetMenuContext<TData>,
  ) => WidgetSelectionControls;
  toHtml?: WidgetDefinition<TData, RichTextNode>['toHtml'];
  resolveLinkTarget?: WidgetDefinition<
    TData,
    RichTextNode
  >['resolveLinkTarget'];
  htmlRenderers?: WidgetDefinition<TData, RichTextNode>['htmlRenderers'];
}

export type CreateRteWidgetDefinitionOptions<TData = RteBusinessWidgetData> =
  RteWidgetDefinitionOptions<TData> &
    (
      | { component: React.ComponentType }
      | { component?: never; kind: 'inline' }
    ) &
    (
      | { resize?: CustomWidgetResize<TData> }
      // Default decode stores a source node. An encoder may normalize it while
      // preserving the width written by resize.
      | { resize: DefaultWidgetResize<TData>; decode?: never; kind?: 'block' }
    );

export function createRteWidgetDefinition<TData = RteBusinessWidgetData>({
  component: Component,
  decode: decodeData,
  encode: encodeData,
  insert,
  key,
  matches,
  kind = 'block',
  isDecorator = true,
  wireType,
  wireTypes,
  selectionMenu,
  selectionControls,
  resize,
  toHtml,
  resolveLinkTarget,
  htmlRenderers,
}: CreateRteWidgetDefinitionOptions<TData>): WidgetDefinition<
  TData,
  RichTextNode
> {
  const decode = (
    raw: RichTextNode,
    context = createWidgetDecodeContext(raw),
  ): TData => {
    if (decodeData) return decodeData(raw, context);
    return (
      kind === 'inline' || typeof kind === 'function'
        ? decodeDefaultInlineWidget(raw, context)
        : { sourceNode: raw }
    ) as TData;
  };
  const encode =
    encodeData ?? (data => (data as RteBusinessWidgetData).sourceNode);
  const shared = Component ? () => <Component /> : undefined;
  const customResize = resize && 'applySize' in resize ? resize : undefined;
  const getDefaultLayout = resize
    ? (node: RichTextNode, contentWidth: number, data?: TData) =>
        getDefaultResizeLayout(
          customResize?.readSize?.(node) ?? node,
          contentWidth,
          resize,
          customResize?.getSizeBasis?.(data ?? decode(node), contentWidth) ?? {
            width: contentWidth,
          },
        )
    : undefined;
  const resolvedResize: WidgetDefinition<TData, RichTextNode>['resize'] =
    resize && getDefaultLayout
      ? {
          direction: resize.direction,
          minWidth: resize.minWidth,
          alignment: resize.alignment,
          getLayout: customResize?.getLayout ?? getDefaultLayout,
          getSizeBasis: customResize?.getSizeBasis,
          applySize:
            customResize?.applySize ??
            ((data, size) => ({
              ...data,
              sourceNode: {
                ...(data as RteBusinessWidgetData).sourceNode,
                ...(resize.direction !== WIDGET_RESIZE_DIRECTION.VERTICAL && {
                  width: size.width,
                }),
                ...(resize.direction !== WIDGET_RESIZE_DIRECTION.HORIZONTAL && {
                  height: size.height,
                }),
              },
            })),
        }
      : undefined;
  const alignment: WidgetBlockAlignment<TData> | undefined =
    resolvedResize?.alignment ??
    (!decodeData && resolvedResize
      ? {
          applyPosition: (data, position) => {
            const { sourceNode } = data as RteBusinessWidgetData;
            return sourceNode.position === position
              ? data
              : { ...data, sourceNode: { ...sourceNode, position } };
          },
        }
      : undefined);
  const matchesNode =
    matches ??
    ((raw: RichTextNode) => (wireTypes ?? [wireType]).includes(raw.type ?? ''));
  const views: WidgetViewDefinition[] = (
    typeof kind === 'function'
      ? (['inline', 'block', 'hidden', 'transparent'] as const)
      : [kind]
  ).map(layout => ({
    component:
      getDefaultLayout && !customResize?.getLayout && Component
        ? ({ node, context }) => (
            <View style={getDefaultLayout(node, context.contentWidth)}>
              <Component />
            </View>
          )
        : shared,
    kind: layout,
    isDecorator: layout === 'block' && isDecorator,
    wireType: wireTypes ? undefined : wireType,
    wireTypes,
    matches: (raw: RichTextNode, registry) =>
      matchesNode(raw as RichTextNode, registry) &&
      (typeof kind === 'function'
        ? kind(raw as RichTextNode, registry)
        : kind) === layout,
  }));
  return {
    component: shared,
    decode,
    encode,
    insert,
    key,
    wireType,
    wireTypes,
    kind,
    matches: matchesNode,
    view: typeof kind === 'function' ? views : views[0],
    selectionMenu:
      resolvedResize && alignment
        ? withBlockAlignment(
            selectionMenu ?? getDefaultSelectionMenu,
            resolvedResize,
            alignment,
            encode,
          )
        : selectionMenu,
    selectionControls,
    resize: resolvedResize,
    toHtml,
    resolveLinkTarget,
    htmlRenderers,
  };
}
