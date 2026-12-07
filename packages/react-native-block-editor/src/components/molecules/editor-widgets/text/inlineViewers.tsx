/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description External text and inline node views.
 */
/**
 * text/inlineViewers — Registry 驱动的 inline 节点渲染器。
 *
 * 文本、链接、emoji、换行等节点各自注册 Viewer；本文件只负责按 wire type
 * 分发、建立 Widget Context 和未知节点降级，不再维护 type switch / if-chain。
 */
import { isNumber } from 'es-toolkit';
import React from 'react';
import { Text } from 'react-native';

import type { WidgetViewProps } from '../../editor/core/registry/types';
import { resolveRenderFontFamily } from '../../editor/utils/fontFamily';
import {
  getLineHeight,
  mergeTextStyles,
  parseCssTextStyle,
  resolveFormatStyle,
} from '../../editor/utils/textStyles';
import type {
  RichTextNode,
  RichTextRenderContext,
} from '../../editor/view/types';

function getNodeTextStyle(node: RichTextNode, context: RichTextRenderContext) {
  const textStyle = mergeTextStyles(
    { color: context.inheritedTextColor ?? context.defaultTextStyle?.color },
    parseCssTextStyle(node.style, node.textStyle),
    resolveFormatStyle(node.format ?? node.textFormat),
  );

  if (isNumber(context.textLineHeight)) {
    textStyle.lineHeight = Math.max(
      isNumber(textStyle.lineHeight) ? textStyle.lineHeight : 0,
      context.textLineHeight,
    );
  }

  if (
    isNumber(textStyle.fontSize) &&
    (!textStyle.lineHeight || textStyle.lineHeight < textStyle.fontSize)
  ) {
    textStyle.lineHeight = getLineHeight(textStyle);
  }

  textStyle.fontFamily = resolveRenderFontFamily(
    context,
    textStyle.fontFamily ??
      context.inheritedFontFamily ??
      context.defaultFontFamily,
    {
      ...textStyle,
      fontWeight: textStyle.fontWeight ?? context.inheritedFontWeight,
      fontStyle: textStyle.fontStyle ?? context.inheritedFontStyle,
    },
  );
  return textStyle;
}

export function ProtectedTokenInlineViewer({ context, node }: WidgetViewProps) {
  const textStyle = getNodeTextStyle(node, context);
  const variableName = String(
    node.variableName ?? node.tokenKey ?? node.protectedToken ?? '',
  );
  // A caller may override the default variable appearance without placing
  // business-specific variable names in the renderer. Explicit format wins.
  if (
    node.type === 'variable' &&
    node.hasUserStyle === false &&
    context.variableDefinitions?.[variableName]?.defaultBold !== false
  ) {
    textStyle.fontWeight = '700';
  }
  const variableDisplay = context.variableDefinitions?.[variableName]?.display;

  // displayText 经 RichTextNode 的索引签名（`[key: string]: unknown`）取值，类型为
  // unknown —— 直接进 `??` 链会污染整条表达式（无法赋给 ReactNode）。显式收窄到 string。
  const displayText =
    typeof node.displayText === 'string' ? node.displayText : undefined;

  return (
    <Text style={textStyle}>
      {variableDisplay ?? displayText ?? node.text ?? variableName}
    </Text>
  );
}

export function TextInlineViewer({ context, node }: WidgetViewProps) {
  if (!node.text) {
    return null;
  }

  return <Text style={getNodeTextStyle(node, context)}>{node.text}</Text>;
}
