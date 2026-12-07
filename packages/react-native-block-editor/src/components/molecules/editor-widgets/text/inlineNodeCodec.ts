/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Default text, linebreak, tab and protected-token decode/encode.
 */
import { isString } from 'es-toolkit';

import type {
  InlineWidgetData,
  WidgetDecodeContext,
} from '../../editor/core/registry/types';
import type { EditorTextRun } from '../../editor/core/text/types';
import type { RichTextNode } from '../../editor/types';
import { isDefaultTextColor } from '../../editor/utils/colors';
import { parseCssTextStyle } from '../../editor/utils/textStyles';
import { buildInlineNodeFromRun } from './inlineNodeEncoding';
import { inferTextStyleFromInlineNode } from './textNodeStyles';

function textRun(
  node: RichTextNode,
  context: WidgetDecodeContext,
  text: string,
): EditorTextRun {
  const color = parseCssTextStyle(
    context.parentNode.style,
    context.parentNode.textStyle,
    node.style,
    node.textStyle,
  ).color;
  const declaredColor = context.style
    ? parseCssTextStyle(node.style, node.textStyle).color
    : color;
  return {
    ...(typeof declaredColor === 'string' &&
    (context.style !== undefined || isDefaultTextColor(declaredColor))
      ? { colorExplicit: true }
      : {}),
    ...(context.containers?.length
      ? { inlineContainers: context.containers }
      : {}),
    link: context.link ? { ...context.link, text } : null,
    style: inferTextStyleFromInlineNode(
      node,
      context.parentNode,
      context.style,
    ),
    text,
  };
}

export const plainTextCodec = {
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => {
    const text = isString(node.text) ? node.text : '';
    // 防御性清理：extended-text 节点的 text 字段应该是纯文本，
    // 但后端可能存储了包含 HTML 标签的脏数据（例如 "<p><br/><br/></p>"）。
    // 这种情况直接 strip HTML 标签，还原为纯文本。
    return {
      sourceNode: node,
      runs: [
        textRun(
          node,
          context,
          /<[a-zA-Z/][^>]*>/.test(text)
            ? text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
            : text,
        ),
      ],
    };
  },
  encode: (data: InlineWidgetData): RichTextNode => ({
    ...data.sourceNode,
    ...buildInlineNodeFromRun(data.runs[0]),
    children: undefined,
  }),
};
export const linebreakTextCodec = {
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => ({
    sourceNode: node,
    runs: [textRun(node, context, '\n')],
  }),
  encode: (data: InlineWidgetData): RichTextNode => data.sourceNode,
};
export const tabTextCodec = {
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => ({
    sourceNode: node,
    runs: [textRun(node, context, '\t')],
  }),
  encode: plainTextCodec.encode,
};

// Web PR #16945: variable replaces the old waitlist-email-variable wire type.
const VARIABLE_LABELS: Record<string, string> = {
  first_name: '[First name]',
  approval_first_name: '[First name]',
  purchase_link: '[Purchase link]',
  shop_name: '[Shop name]',
  expires_at: '[Expiration date and time]',
  expiration_date_and_time: '[Expiration date and time]',
  item_name: '[Item name/Post title]',
};

export const variableTextCodec = {
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => {
    const variableName = isString(node.variableName) ? node.variableName : '';
    const display =
      isString(node.text) && node.text.startsWith('[')
        ? node.text
        : (VARIABLE_LABELS[variableName] ?? `[${variableName}]`);
    return {
      sourceNode: node,
      runs: [
        { ...textRun(node, context, display), protectedToken: variableName },
      ],
    };
  },
  encode: plainTextCodec.encode,
};
