/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Render read-only JSON/HTML inside an existing RTE host, without creating a registry.
 */
import React, { useMemo } from 'react';
import { Linking, View } from 'react-native';
import RenderHtml, {
  defaultFallbackFonts,
  defaultSystemFonts,
} from 'react-native-render-html';

import { useRteHost } from '../core/context/RteHostContext';
import { useRteFontRuntime } from '../core/fonts/RteFontRuntimeContext';
import { collectFontRequests } from '../core/fonts/collectFontRequests';
import { SYSTEM_FONT_FAMILY } from '../core/fonts/fontRuntime';
import { useRteFontResolver } from '../core/fonts/useRteFontResources';
import { parseRichTextContent } from '../serialization/parseRichTextContent';
import { sanitizeUrl } from '../utils/common';
import { parseCssTextStyle } from '../utils/textStyles';
import { renderBlockNodes } from './renderers/renderBlockNodes';
import { htmlTagStyles, richTextStyles } from './styles';
import type {
  RichTextRenderContext,
  RichTextRendererProps,
  RichTextRootNode,
} from './types';

/** CSS font-weight 关键字/数值字符串 → 字体档位数字（'bold' → 700，非法回退 400）。 */
function toNumericFontWeight(weight?: string | number) {
  return weight === 'bold'
    ? 700
    : Number.parseInt(String(weight ?? 400), 10) || 400;
}

function RichTextDocument({
  context,
  progressiveMount,
  root,
}: {
  context: RichTextRenderContext;
  progressiveMount?: boolean;
  root: RichTextRootNode;
}) {
  const renderedNodes = useMemo(
    () =>
      renderBlockNodes(
        root.children,
        'rich-text-node',
        context,
        progressiveMount,
      ),
    [context, progressiveMount, root],
  );

  return <View style={richTextStyles.katanaDocument}>{renderedNodes}</View>;
}

export function RichTextContentRenderer({
  bodyJson,
  htmlValue,
  htmlTagsStyles,
  onLinkPress,
  onMediaPress,
  plainText,
  progressiveMount,
  variableDefinitions,
}: RichTextRendererProps) {
  const host = useRteHost();
  const fontRuntime = useRteFontRuntime();
  const linkNavigationDisabled = host.disableLinkNavigation;
  const { contentWidth } = host;
  const parsedContent = useMemo(
    () =>
      parseRichTextContent(bodyJson, plainText, htmlValue, host.widgetRegistry),
    [bodyJson, htmlValue, plainText, host.widgetRegistry],
  );
  const fontRequests = useMemo(
    () =>
      parsedContent.kind === 'katana'
        ? collectFontRequests(
            parsedContent.root.children,
            host.defaultTextStyle?.fontFamily ?? host.defaultFontFamily,
            host.defaultTextStyle,
          )
        : [
            {
              family:
                host.defaultTextStyle?.fontFamily ?? host.defaultFontFamily,
            },
            ...(host.defaultTextStyle
              ? [
                  {
                    family:
                      host.defaultTextStyle.fontFamily ??
                      host.defaultFontFamily,
                    weight: toNumericFontWeight(
                      host.defaultTextStyle.fontWeight,
                    ),
                    italic: host.defaultTextStyle.fontStyle === 'italic',
                  },
                ]
              : []),
            ...[
              ...parsedContent.html.matchAll(/style=(["'])([\s\S]*?)\1/g),
            ].map(match => {
              const style = parseCssTextStyle(match[2]);
              const weight =
                style.fontWeight ?? host.defaultTextStyle?.fontWeight;
              return {
                family:
                  style.fontFamily ??
                  host.defaultTextStyle?.fontFamily ??
                  host.defaultFontFamily,
                weight: toNumericFontWeight(weight),
                italic:
                  (style.fontStyle ?? host.defaultTextStyle?.fontStyle) ===
                  'italic',
              };
            }),
          ],
    [parsedContent, host.defaultFontFamily, host.defaultTextStyle],
  );
  const resolveFontFamily = useRteFontResolver(fontRequests);
  const tagsStyles = useMemo(() => {
    const merged = { ...htmlTagStyles };
    for (const tag of [
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'blockquote',
      'li',
    ]) {
      if (host.defaultTextStyle?.color)
        merged[tag] = { ...merged[tag], color: host.defaultTextStyle.color };
    }
    for (const [tag, style] of Object.entries(htmlTagsStyles ?? {})) {
      merged[tag] = { ...merged[tag], ...style };
    }
    return merged;
  }, [htmlTagsStyles, host.defaultTextStyle]);

  const handleOpenUrl = (url: string) => {
    const safeUrl = sanitizeUrl(url);

    if (!safeUrl || safeUrl === '#') {
      return;
    }

    void Linking.openURL(safeUrl);
  };

  const context = useMemo<RichTextRenderContext>(
    () => ({
      contentWidth,
      disableLinkNavigation: linkNavigationDisabled,
      resolveFontFamily,
      defaultFontFamily: host.defaultFontFamily,
      defaultTextStyle: host.defaultTextStyle,
      variableDefinitions,
      onLinkPress: ({ anchorId, ...payload }) => {
        if (linkNavigationDisabled) return;
        const handler = onLinkPress ?? host.onLinkPress;
        if (handler) {
          handler(payload);
        } else if (anchorId !== undefined) {
          void host.anchors?.scrollToAnchor(anchorId);
        } else {
          handleOpenUrl(payload.url);
        }
      },
      onMediaPress: payload => {
        onMediaPress?.(payload);
        if (!onMediaPress) {
          handleOpenUrl(payload.media.uri);
        }
      },
      widgetRegistry: host.widgetRegistry,
    }),
    [
      contentWidth,
      host.widgetRegistry,
      resolveFontFamily,
      host.defaultFontFamily,
      host.defaultTextStyle,
      linkNavigationDisabled,
      onLinkPress,
      host.onLinkPress,
      host.anchors,
      onMediaPress,
      variableDefinitions,
    ],
  );

  return (
    <RichTextRenderErrorBoundary>
      {parsedContent.kind === 'katana' ? (
        <RichTextDocument
          context={context}
          progressiveMount={progressiveMount}
          root={parsedContent.root}
        />
      ) : (
        <RenderHtml
          contentWidth={contentWidth}
          // RNRH 6 uses function defaultProps, which React 19's JSX runtime
          // ignores. Supply engine defaults explicitly so CSS and semantic
          // tags (strong/em/s/u), em lengths and font fallback stay enabled.
          enableCSSInlineProcessing
          enableUserAgentStyles
          emSize={14}
          baseStyle={{
            color: host.defaultTextStyle?.color,
            fontSize: host.defaultTextStyle?.fontSize,
            fontWeight: host.defaultTextStyle?.fontWeight,
            fontStyle: host.defaultTextStyle?.fontStyle,
            fontFamily: resolveFontFamily(host.defaultFontFamily),
          }}
          systemFonts={[
            ...defaultSystemFonts,
            ...(fontRuntime.fontFamilies?.filter(
              family => resolveFontFamily(family) !== SYSTEM_FONT_FAMILY,
            ) ?? []),
          ]}
          fallbackFonts={defaultFallbackFonts}
          enableExperimentalMarginCollapsing
          // Match browser <p><br /></p> height instead of a two-line RN newline.
          enableExperimentalBRCollapsing
          renderers={host.widgetRegistry.getHtmlRenderers()}
          renderersProps={{
            a: {
              onPress: (_event, href) => {
                if (!href) {
                  return;
                }

                context.onLinkPress({ url: href });
              },
            },
          }}
          source={{
            html: parsedContent.html.trim() ? parsedContent.html : '<p></p>',
          }}
          tagsStyles={tagsStyles}
        />
      )}
    </RichTextRenderErrorBoundary>
  );
}

interface RichTextRenderErrorBoundaryState {
  hasError: boolean;
}

/**
 * Web reference: LexicalPostViewer wraps the whole viewer in ErrorBoundary with
 * a null fallback. Keep malformed remote content local to this description.
 */
class RichTextRenderErrorBoundary extends React.Component<
  React.PropsWithChildren,
  RichTextRenderErrorBoundaryState
> {
  state: RichTextRenderErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RichTextRenderErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}
