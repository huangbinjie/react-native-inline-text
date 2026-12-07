/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Explicit edit/view text composition over the existing content codecs.
 */
import { useMemo } from 'react';

import { parseEnrichedHtmlToTextBlock } from '../../serialization/html-runs';
import { buildBodyJsonFromEditorBlocks } from '../../serialization/serialize';
import type { RichTextLinkPayload } from '../../types';
import { RichTextRenderer } from '../../view/RichTextRenderer';
import { useRteWidgetRegistry } from '../context/RteHostContext';
import { useRteEditContext } from '../context/RteWidgetContext';
import type { WidgetInputOptions } from '../registry/types';
import { WidgetBlockContent } from './WidgetBlockContent';
import { DEFAULT_EDITOR_TEXT_STYLE } from './constants';
import { wrapInlineTextNodes } from './inlineTextNodes';
import { getEditorNativeTextStyle } from './text-styles';

export type RteTextProps =
  | ({ mode: 'edit' } & WidgetInputOptions)
  | ({
      mode: 'view';
      disableLinkNavigation?: boolean;
      onChange?: never;
      onLinkPress?: (payload: RichTextLinkPayload) => void;
    } & Pick<WidgetInputOptions, 'content'>);

export function RteText(props: RteTextProps) {
  if (props.mode === 'edit') return <RteTextEdit {...props} />;
  if (props.mode === 'view') return <RteTextView {...props} />;
  throw new Error('RteText requires an explicit edit/view mode.');
}

function RteTextEdit({
  mode: _mode,
  ...restProps
}: Extract<RteTextProps, { mode: 'edit' }>) {
  const { runtime } = useRteEditContext();
  return <WidgetBlockContent runtime={runtime} options={restProps} />;
}

function RteTextView({
  content,
  onLinkPress,
  disableLinkNavigation,
}: Extract<RteTextProps, { mode: 'view' }>) {
  const registry = useRteWidgetRegistry();
  const bodyJson = useMemo(() => {
    if (content.kind === 'bodyJson') return content.bodyJson;
    if (content.kind === 'nodes')
      return JSON.stringify({
        root: {
          type: 'root',
          children: wrapInlineTextNodes(content.nodes, registry),
        },
      });
    const style = content.style ?? DEFAULT_EDITOR_TEXT_STYLE;
    const data =
      content.kind === 'html'
        ? {
            ...parseEnrichedHtmlToTextBlock(content.html, style, [], registry),
            style,
          }
        : {
            runs: content.runs,
            text: content.runs.map(run => run.text).join(''),
            style,
          };
    return buildBodyJsonFromEditorBlocks(
      [
        {
          id: 'text-view',
          widgetKey: 'text',
          dirty: true,
          data,
        },
      ],
      registry,
    );
  }, [content, registry]);
  return (
    <RichTextRenderer
      bodyJson={bodyJson}
      onLinkPress={onLinkPress}
      disableLinkNavigation={disableLinkNavigation}
      defaultTextStyle={
        (content.kind === 'html' || content.kind === 'runs') && content.style
          ? getEditorNativeTextStyle(content.style)
          : undefined
      }
    />
  );
}
