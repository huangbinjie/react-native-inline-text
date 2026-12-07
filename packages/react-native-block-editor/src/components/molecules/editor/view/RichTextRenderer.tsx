/**
 * RichTextRenderer — 只读富文本渲染入口组件。
 * 接收 bodyJson 字符串或 RichTextNode[]，渲染为原生组件树。
 */
import React, { useMemo } from 'react';

import { RichTextContainer } from '../core/RichTextContainer';
import { useRteDefinitions } from '../core/context/RteDefinitionsContext';
import { useOptionalRteHost } from '../core/context/RteHostContext';
import { RteFontScope } from '../core/fonts/RteFontScope';
import { RichTextContentRenderer } from './RichTextContentRenderer';
import { resolveRichTextViewRegistry } from './createRichTextViewRegistry';
import type { RichTextRendererProps } from './types';

export function RichTextRenderer(props: RichTextRendererProps) {
  const definitions = useRteDefinitions();
  const parentHost = useOptionalRteHost();
  const { widgetDefinitions } = props;
  const parentRegistry = widgetDefinitions
    ? undefined
    : parentHost?.widgetRegistry;
  const widgetRegistry = useMemo(
    () =>
      resolveRichTextViewRegistry(
        widgetDefinitions ?? definitions,
        parentRegistry,
      ),
    [definitions, parentRegistry, widgetDefinitions],
  );

  if (parentHost) {
    return (
      <RteFontScope
        host={{
          ...parentHost,
          widgetRegistry,
          onLinkPress: props.onLinkPress ?? parentHost.onLinkPress,
          disableLinkNavigation:
            parentHost.disableLinkNavigation || props.disableLinkNavigation,
          defaultTextStyle:
            props.defaultTextStyle ?? parentHost.defaultTextStyle,
        }}
        defaultFontFamily={props.defaultFontFamily}
        fontRuntime={props.fontRuntime}
      >
        <RichTextContentRenderer {...props} />
      </RteFontScope>
    );
  }

  return (
    <RichTextContainer
      widgetRegistry={widgetRegistry}
      defaultFontFamily={props.defaultFontFamily}
      defaultTextStyle={props.defaultTextStyle}
      disableLinkNavigation={props.disableLinkNavigation}
      onLinkPress={props.onLinkPress}
      anchorScrollRef={props.anchorScrollRef}
      anchorScrollOffsetRef={props.anchorScrollOffsetRef}
      fontRuntime={props.fontRuntime}
    >
      <RichTextContentRenderer {...props} />
    </RichTextContainer>
  );
}
