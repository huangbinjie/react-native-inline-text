/**
 * @author 黄斌杰
 * @date 2026-11-13
 * @description Read-only text layout shared by paragraphs and headings.
 */
import type { TextStyle } from 'react-native';

import { getEditorParagraphLineHeight } from '../../editor/constants';
import type { RichTextNode, RichTextRenderContext } from '../../editor/types';
import {
  getLineHeight,
  parseCssTextStyle,
} from '../../editor/utils/textStyles';
import { EnrichedTextSegment } from './EnrichedTextSegment';

function getMinimumLineHeight(
  style: TextStyle,
  children: readonly RichTextNode[] = [],
  inheritedParagraphFontSize?: number,
): number {
  const paragraphFontSize =
    inheritedParagraphFontSize === undefined
      ? undefined
      : (style.fontSize ?? inheritedParagraphFontSize);
  const explicitLineHeight =
    paragraphFontSize !== undefined && style.lineHeight !== undefined
      ? getEditorParagraphLineHeight(paragraphFontSize, style.lineHeight)
      : style.lineHeight;
  let lineHeight = Math.max(
    explicitLineHeight ?? 0,
    style.fontSize
      ? Math.round(getLineHeight({ fontSize: style.fontSize }))
      : 0,
  );
  for (const child of children) {
    lineHeight = Math.max(
      lineHeight,
      getMinimumLineHeight(
        parseCssTextStyle(child.style, child.textStyle),
        child.children,
        paragraphFontSize,
      ),
    );
  }
  return lineHeight;
}

export function resolveTextBlockViewStyle(
  style: TextStyle,
  children?: readonly RichTextNode[],
  paragraphFontSize?: number,
): TextStyle {
  // Web's text color menu styles the runs. Applying their background to the
  // outer RN Text paints the full width instead of the glyph range.
  const { backgroundColor: _inlineBackground, ...blockStyle } = style;
  // iOS RN Text fixes the line box to lineHeight. Give the largest run room,
  // as the editor's native input does when it lays out mixed font sizes.
  return {
    ...blockStyle,
    lineHeight: getMinimumLineHeight(blockStyle, children, paragraphFontSize),
  };
}

export function TextBlockContent({
  node,
  nodeKey,
  context,
  style,
}: {
  node: RichTextNode;
  nodeKey: string;
  context: RichTextRenderContext;
  style: TextStyle;
}) {
  return (
    <EnrichedTextSegment
      key={nodeKey}
      nodes={node.children ?? []}
      context={context}
      style={style}
    />
  );
}
