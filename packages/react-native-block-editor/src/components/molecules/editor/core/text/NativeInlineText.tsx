/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Default read-only projection for componentless native text nodes.
 */
import type { ReactNode } from 'react';
import { Text, type TextStyle } from 'react-native';

import type {
  RenderInlineNodes,
  RichTextNode,
  RichTextRenderContext,
} from '../../types';
import { resolveRenderFontFamily } from '../../utils/fontFamily';
import { useRteAnchor } from '../context/useRteAnchor';
import type { WidgetViewProps } from '../registry/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from './constants';
import { decodeInlineText } from './inlineTextCodec';
import { getEditorNativeTextStyle } from './text-styles';
import type { EditorTextRun, EditorTextStyle } from './types';
import { collectTextAnchorIds } from './useTextAnchors';

type InlineNodeRenderer = (
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  projectedChildren?: RenderInlineNodes,
) => ReactNode;

export function NativeInlineText({
  node,
  nodeKey,
  context,
  renderNode,
}: WidgetViewProps & { renderNode: InlineNodeRenderer }) {
  const inherited = {
    ...context.defaultTextStyle,
    ...context.inheritedTextStyle,
  };
  const color =
    context.inheritedTextStyle?.color ??
    context.inheritedTextColor ??
    context.defaultTextStyle?.color;
  const weight =
    context.inheritedTextStyle?.fontWeight ??
    context.inheritedFontWeight ??
    context.defaultTextStyle?.fontWeight;
  const baseline: EditorTextStyle = {
    ...DEFAULT_EDITOR_TEXT_STYLE,
    bold: weight === 'bold' || Number(weight) >= 600,
    italic:
      (context.inheritedTextStyle?.fontStyle ??
        context.inheritedFontStyle ??
        context.defaultTextStyle?.fontStyle) === 'italic',
    color: typeof color === 'string' ? color : undefined,
    fontFamily:
      context.inheritedTextStyle?.fontFamily ??
      context.inheritedFontFamily ??
      context.defaultTextStyle?.fontFamily ??
      context.defaultFontFamily ??
      'system',
    fontSize: inherited.fontSize ?? DEFAULT_EDITOR_TEXT_STYLE.fontSize,
    lineHeight:
      inherited.lineHeight ??
      context.textLineHeight ??
      DEFAULT_EDITOR_TEXT_STYLE.lineHeight,
    underline: inherited.textDecorationLine?.includes('underline') ?? false,
    strikethrough:
      inherited.textDecorationLine?.includes('line-through') ?? false,
  };
  const runs = decodeInlineText(
    node,
    context.widgetRegistry,
    node,
    undefined,
    undefined,
    baseline,
  );
  const projectedRuns = runs.map(run => ({
    ...run,
    inlineContainers: run.inlineContainers?.filter(
      wrapper => wrapper.sourceNode !== node,
    ),
  }));
  const anchor = useRteAnchor(
    collectTextAnchorIds(runs, context.widgetRegistry, false),
  );
  const project = (
    items: readonly EditorTextRun[],
    depth: number,
    viewContext: RichTextRenderContext,
    prefix: string,
  ): ReactNode[] => {
    const output: ReactNode[] = [];
    for (let index = 0; index < items.length; ) {
      const run = items[index];
      const wrapper = run.inlineContainers?.[depth];
      const key = `${prefix}-${index}`;
      if (wrapper) {
        let end = index + 1;
        while (
          end < items.length &&
          items[end].inlineContainers?.[depth]?.key === wrapper.key
        )
          end++;
        const group = items.slice(index, end);
        const view = viewContext.widgetRegistry.getViewByWireType(
          wrapper.sourceNode.type ?? '',
          wrapper.sourceNode,
        );
        if (view?.component) {
          const children: RenderInlineNodes = (
            requested,
            childKey,
            childContext,
          ) => {
            const sourceChildren = wrapper.sourceNode.children ?? [];
            if (
              requested &&
              (requested.length !== sourceChildren.length ||
                requested.some(
                  (child, childIndex) => child !== sourceChildren[childIndex],
                ))
            ) {
              return requested.map((child, childIndex) =>
                renderNode(child, `${childKey}-${childIndex}`, childContext),
              );
            }
            return project(group, depth + 1, childContext, childKey);
          };
          output.push(
            renderNode(wrapper.sourceNode, key, viewContext, children),
          );
        } else if (view?.kind !== 'hidden')
          output.push(...project(group, depth + 1, viewContext, key));
        index = end;
        continue;
      }
      const baseStyle = getEditorNativeTextStyle(run.style);
      const inheritedStyle = viewContext.inheritedTextStyle;
      const decorations = [
        ...new Set(
          [baseStyle.textDecorationLine, inheritedStyle?.textDecorationLine]
            .filter(Boolean)
            .join(' ')
            .split(' '),
        ),
      ].join(' ') as TextStyle['textDecorationLine'];
      const style: TextStyle = {
        ...baseStyle,
        backgroundColor: run.style.backgroundColor,
        color:
          run.style.color === baseline.color && !run.colorExplicit
            ? (inheritedStyle?.color ??
              viewContext.inheritedTextColor ??
              baseStyle.color)
            : baseStyle.color,
        fontSize:
          run.style.fontSize === baseline.fontSize
            ? (inheritedStyle?.fontSize ?? baseStyle.fontSize)
            : baseStyle.fontSize,
        fontWeight:
          run.style.bold === baseline.bold
            ? (inheritedStyle?.fontWeight ?? baseStyle.fontWeight)
            : baseStyle.fontWeight,
        fontStyle:
          run.style.italic === baseline.italic
            ? (inheritedStyle?.fontStyle ?? baseStyle.fontStyle)
            : baseStyle.fontStyle,
        textDecorationLine: decorations || undefined,
        fontFamily: resolveRenderFontFamily(
          viewContext,
          baseStyle.fontFamily ??
            viewContext.inheritedFontFamily ??
            viewContext.defaultFontFamily,
          baseStyle,
        ),
      };
      const link = run.link;
      const hasLinkView = run.inlineContainers
        ?.slice(0, depth)
        .some(
          container =>
            container.key === link?.key &&
            Boolean(
              viewContext.widgetRegistry.getViewByWireType(
                container.sourceNode.type ?? '',
                container.sourceNode,
              )?.component,
            ),
        );
      output.push(
        <Text
          key={key}
          style={style}
          onPress={
            link && !hasLinkView && !viewContext.disableLinkNavigation
              ? () =>
                  viewContext.onLinkPress({
                    node: link.sourceNode,
                    url: link.url,
                  })
              : undefined
          }
        >
          {run.text}
        </Text>,
      );
      index++;
    }
    return output;
  };
  return (
    <Text ref={anchor}>{project(projectedRuns, 0, context, nodeKey)}</Text>
  );
}
