/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Paragraph text rendering and subscribed sibling-runtime visibility.
 */
import { isNumber } from 'es-toolkit';
import React, { useSyncExternalStore } from 'react';
import { type TextStyle, View } from 'react-native';

import {
  DEFAULT_PARAGRAPH_TEXT_STYLE,
  EDITOR_TEXT_LINE_HEIGHT,
} from '../../editor/constants';
import {
  adjacentBlockListStyle,
  getAdjacentViewBlockStyles,
} from '../../editor/core/adjacentBlockLayout';
import type { WidgetViewProps } from '../../editor/core/registry/types';
import type { RichTextNode, RichTextRenderContext } from '../../editor/types';
import { resolveRenderFontFamily } from '../../editor/utils/fontFamily';
import {
  getLineHeight,
  mergeTextStyles,
  parseCssTextStyle,
  resolveFormatStyle,
} from '../../editor/utils/textStyles';
import { isInlineRichTextNode } from '../../editor/view/renderers/isInlineRichTextNode';
import { richTextStyles } from '../../editor/view/styles';
import { EnrichedTextSegment } from './EnrichedTextSegment';
import {
  TextBlockContent,
  resolveTextBlockViewStyle,
} from './TextBlockContent';
import {
  isBlankParagraph,
  shouldHideEmptyParagraph,
} from './paragraphVisibility';
import { textNodeViewStyles } from './styles';
import {
  getParagraphLineLayout,
  resolveParagraphTypography,
} from './textNodeStyles';

const subscribeToNothing = () => () => {};

const INDENT_PX = 24 as const;

export function Paragraph({
  node,
  nodeKey: key,
  context,
  isLast,
  currentBlock,
  renderBlockNode,
}: WidgetViewProps & {
  renderBlockNode(
    node: RichTextNode,
    key: string,
    context: RichTextRenderContext,
    isLast: boolean,
  ): React.ReactNode;
}) {
  const isBlank = isBlankParagraph(node);
  const getHidden = () => isBlank && shouldHideEmptyParagraph(currentBlock);
  const hidden = useSyncExternalStore(
    (isBlank ? currentBlock?.subscribeVisibility : undefined) ??
      subscribeToNothing,
    getHidden,
    getHidden,
  );
  if (hidden) return null;
  const children = node.children ?? [];
  const hasBlockChild = children.some(
    child => !isInlineRichTextNode(child, context),
  );
  const paragraphTypography =
    !context.listItemTextStyle && !hasBlockChild
      ? resolveParagraphTypography(node, context.defaultTextStyle)
      : undefined;
  const paragraphLayout =
    !context.listItemTextStyle && !hasBlockChild
      ? getParagraphLineLayout(
          paragraphTypography?.fontSize,
          paragraphTypography?.lineHeight,
        )
      : undefined;
  const paragraphStyle = mergeTextStyles(
    DEFAULT_PARAGRAPH_TEXT_STYLE,
    context.defaultTextStyle,
    context.listItemTextStyle,
    // Web: nodes/paragraph/KatanaParagraphNode.tsx:145–154 uses style for block CSS.
    parseCssTextStyle(node.textStyle, node.style),
    resolveFormatStyle(node.format ?? node.textFormat),
    paragraphTypography,
  );
  paragraphStyle.lineHeight =
    paragraphLayout?.lineHeight ??
    Math.max(
      isNumber(paragraphStyle.lineHeight) ? paragraphStyle.lineHeight : 0,
      EDITOR_TEXT_LINE_HEIGHT,
    );

  // listitem.format (Lexical ElementFormat) 是 listitem 整体对齐的真正语义源,
  // inner katana-paragraph.style 的 text-align 经常与 listitem.format 不一致
  // (App serializer 强制 inner = left 作占位 + Web 可能冗余写 left), 渲染时应
  // 让 outer format 始终胜出。与 deserialization 端 resolveFormatStyle 主路径
  // 的优先级对齐 —— 内层 paragraph 在 listitem 下不是 source of truth。
  const paragraphFamily =
    paragraphStyle.fontFamily ??
    context.listItemTextStyle?.fontFamily ??
    context.inheritedFontFamily ??
    context.defaultFontFamily;
  paragraphStyle.fontFamily = resolveRenderFontFamily(
    context,
    paragraphFamily,
    paragraphStyle,
  );
  const inheritedAlign = context.listItemTextStyle?.textAlign;
  const inheritedListLineHeight = context.listItemTextStyle?.lineHeight;
  const effectiveStyle: TextStyle = {
    ...paragraphStyle,
    ...(inheritedAlign ? { textAlign: inheritedAlign } : null),
    ...(isNumber(inheritedListLineHeight)
      ? {
          lineHeight: Math.max(
            isNumber(paragraphStyle.lineHeight) ? paragraphStyle.lineHeight : 0,
            inheritedListLineHeight,
          ),
        }
      : null),
  };

  const adjustedStyle = resolveTextBlockViewStyle(
    effectiveStyle,
    children,
    paragraphLayout ? effectiveStyle.fontSize : undefined,
  );
  const paragraphContext: RichTextRenderContext = {
    ...context,
    inheritedTextColor: adjustedStyle.color,
    inheritedTextStyle: adjustedStyle,
    inheritedFontFamily: paragraphFamily,
    inheritedFontWeight:
      paragraphStyle.fontWeight ?? context.inheritedFontWeight,
    inheritedFontStyle: paragraphStyle.fontStyle ?? context.inheritedFontStyle,
    textLineHeight: isNumber(adjustedStyle.lineHeight)
      ? adjustedStyle.lineHeight
      : undefined,
  };
  const indentLevel =
    isNumber(node.indent) && node.indent > 0 ? node.indent : 0;
  const indentStyle =
    indentLevel > 0 ? { paddingLeft: indentLevel * INDENT_PX } : null;

  if (children.length === 0) {
    const height = paragraphLayout?.minHeight ?? getLineHeight(adjustedStyle);
    return (
      <View
        key={key}
        style={[
          textNodeViewStyles.emptyParagraph,
          { height },
          indentStyle,
          !isLast ? richTextStyles.blockSpacing : null,
        ]}
      />
    );
  }

  // Web Lexical editor occasionally wraps block-level embeds (banners, media,
  // dividers, …) inside a `katana-paragraph`. Splitting children into runs of
  // inline text and block embeds lets the block layer render those embeds
  // instead of silently dropping them in the inline path.
  if (!hasBlockChild) {
    return (
      <View
        key={key}
        style={[
          indentStyle,
          { minHeight: paragraphLayout?.minHeight },
          !isLast ? richTextStyles.blockSpacing : null,
        ]}
      >
        <TextBlockContent
          node={node}
          nodeKey={key}
          context={paragraphContext}
          style={adjustedStyle}
        />
      </View>
    );
  }

  const segments: React.ReactNode[] = [];
  const adjacentStyles = getAdjacentViewBlockStyles(
    children,
    context.widgetRegistry,
    context.contentWidth,
  );
  let inlineRun: RichTextNode[] = [];
  let runIndex = 0;

  const flushInlineRun = () => {
    if (inlineRun.length === 0) {
      return;
    }

    const segmentKey = `${key}-text-${runIndex}`;

    const text = (
      <EnrichedTextSegment
        key={segmentKey}
        nodes={inlineRun}
        context={paragraphContext}
        style={adjustedStyle}
      />
    );
    segments.push(
      adjacentStyles.size ? (
        <View key={segmentKey} style={{ width: '100%' }}>
          {text}
        </View>
      ) : (
        text
      ),
    );
    inlineRun = [];
    runIndex += 1;
  };

  children.forEach((child, index) => {
    if (isInlineRichTextNode(child, context)) {
      inlineRun.push(child);

      return;
    }

    flushInlineRun();
    const block = renderBlockNode(
      child,
      `${key}-block-${index}`,
      paragraphContext,
      index === children.length - 1,
    );
    segments.push(
      adjacentStyles.size ? (
        <View
          key={`${key}-slot-${index}`}
          style={adjacentStyles.get(index) ?? { width: '100%' }}
        >
          {block}
        </View>
      ) : (
        block
      ),
    );
  });

  flushInlineRun();

  return (
    <View
      key={key}
      style={[
        indentStyle,
        !isLast ? richTextStyles.blockSpacing : null,
        adjacentStyles.size ? adjacentBlockListStyle : null,
      ]}
    >
      {segments}
    </View>
  );
}
