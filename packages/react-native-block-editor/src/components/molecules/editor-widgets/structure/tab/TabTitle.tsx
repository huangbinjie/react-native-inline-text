/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Tab title typography while retaining the core inline renderer and fonts.
 */
import React from 'react';

import { HEADING_TEXT_STYLE_MAP } from "../../text/headingConstants";
import { DEFAULT_PARAGRAPH_TEXT_STYLE } from "../../../editor/constants";
import { useRteFont } from "../../../editor/runtime";
import type {
  RenderBlockNodes,
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import {
  getLineHeight,
  mergeTextStyles,
  parseCssTextStyle,
  resolveFormatStyle,
} from "../../../editor/utils/textStyles";

import { EnrichedTextSegment } from '../../text/EnrichedTextSegment';

interface TabTitleProps {
  node: RichTextNode;
  context: RichTextRenderContext;
}

function TabTitleText({ node, context }: TabTitleProps) {
  const isHeading = node.type === 'heading' || node.type === 'extended-heading';
  const tag = node.tag ?? 'h2';
  const baseStyle = isHeading
    ? (HEADING_TEXT_STYLE_MAP[tag] ?? HEADING_TEXT_STYLE_MAP.h2)
    : DEFAULT_PARAGRAPH_TEXT_STYLE;
  const explicitStyle = parseCssTextStyle(node.style, node.textStyle);
  const style = mergeTextStyles(
    baseStyle,
    context.defaultTextStyle,
    // Web headings declare their own weight (h2 = 700), overriding the
    // active/inactive title wrapper's inherited 600/400 weight.
    // Web: lexical/theme/useRichTextTheme.ts:87-94; constants/defaultFontWeights.ts:4.
    isHeading ? { fontWeight: baseStyle.fontWeight } : undefined,
    explicitStyle,
    resolveFormatStyle(node.format ?? node.textFormat),
  );
  if (explicitStyle.fontSize != null && explicitStyle.lineHeight == null) {
    style.lineHeight = getLineHeight({ ...style, lineHeight: undefined });
  }
  const { fontStyle } = useRteFont({
    family: style.fontFamily ?? context.defaultFontFamily,
    weight: style.fontWeight === 'bold' ? 700 : Number(style.fontWeight ?? 400),
    italic: style.fontStyle === 'italic',
  });
  return (
    <EnrichedTextSegment
      nodes={node.children ?? []}
      context={{
        ...context,
        inheritedFontFamily: style.fontFamily ?? context.defaultFontFamily,
      }}
      style={{ ...style, ...fontStyle }}
      numberOfLines={1}
    />
  );
}

export function renderTabTitleChildren(
  children: RichTextNode[],
  context: RichTextRenderContext,
  renderBlockNodes: RenderBlockNodes,
) {
  return children.map((child, index) => {
    if (
      ['heading', 'extended-heading', 'paragraph', 'katana-paragraph'].includes(
        child.type ?? '',
      )
    ) {
      return <TabTitleText key={index} node={child} context={context} />;
    }
    return renderBlockNodes([child], `tab-title-${index}`, context);
  });
}
