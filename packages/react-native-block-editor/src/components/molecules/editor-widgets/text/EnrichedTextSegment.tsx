/**
 * @author 黄斌杰
 * @date 2026-11-17
 * @description Render read-only native text and dispatch its link presses.
 */
import { useMemo } from 'react';
import { I18nManager, Platform, type TextStyle } from 'react-native';
import {
  type InlineStyle,
  RichText,
  type StyledText,
  type TextAnnotation,
  type TextDefaults,
} from 'react-native-inline-text';

import { EDITOR_LINK_STYLE } from '../../editor/constants';
import { useRteAnchor } from '../../editor/core/context/useRteAnchor';
import { DEFAULT_EDITOR_TEXT_STYLE } from '../../editor/core/text/constants';
import { decodeInlineText } from '../../editor/core/text/inlineTextCodec';
import { collectTextAnchorIds } from '../../editor/core/text/useTextAnchors';
import type {
  RichTextLinkTarget,
  RichTextNode,
  RichTextRenderContext,
} from '../../editor/types';
import { toNativeColor } from '../../editor/utils/colors';
import { resolveRenderFontFamily } from '../../editor/utils/fontFamily';
import {
  parseCssTextStyle,
  resolveFormatStyle,
} from '../../editor/utils/textStyles';
import { resolveLinkTarget } from '../structure/link/linkRendering';

const NATIVE_FONT_WEIGHTS = {
  normal: '400',
  bold: '700',
  ultralight: '100',
  thin: '200',
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  condensedBold: '700',
  condensed: '400',
  heavy: '800',
  black: '900',
} as const;

function toNativeFontWeight(weight: TextStyle['fontWeight']) {
  return weight == null
    ? undefined
    : (NATIVE_FONT_WEIGHTS[weight as keyof typeof NATIVE_FONT_WEIGHTS] ??
        (String(weight) as InlineStyle['fontWeight']));
}

export function EnrichedTextSegment({
  nodes,
  context,
  style,
  numberOfLines,
}: {
  nodes: readonly RichTextNode[];
  context: RichTextRenderContext;
  style: TextStyle;
  numberOfLines?: number;
}) {
  const projection = useMemo(() => {
    const { widgetRegistry, variableDefinitions, disableLinkNavigation } =
      context;
    const color = typeof style.color === 'string' ? style.color : undefined;
    const fontWeight = toNativeFontWeight(style.fontWeight);
    const inheritedFontFamily =
      context.inheritedFontFamily ?? context.defaultFontFamily;
    const baseline = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: Number(fontWeight) >= 600,
      italic: style.fontStyle === 'italic',
      underline: style.textDecorationLine?.includes('underline') ?? false,
      strikethrough:
        style.textDecorationLine?.includes('line-through') ?? false,
      color,
      fontSize: style.fontSize ?? DEFAULT_EDITOR_TEXT_STYLE.fontSize,
      lineHeight: style.lineHeight ?? DEFAULT_EDITOR_TEXT_STYLE.lineHeight,
      fontFamily: inheritedFontFamily ?? 'system',
    };
    const parent: RichTextNode = {};
    const runs = nodes
      .filter(
        node =>
          widgetRegistry.getViewByWireType(node.type ?? '', node)?.kind !==
          'hidden',
      )
      .flatMap(node =>
        decodeInlineText(
          node,
          widgetRegistry,
          parent,
          undefined,
          undefined,
          baseline,
        ),
      );
    const anchors = collectTextAnchorIds(runs, widgetRegistry);
    const links = new Map<string, RichTextLinkTarget>();
    const linkTargets = new Map<string | RichTextNode, string>();
    const styles: Array<StyledText['styles'][number]> = [];
    const annotations: TextAnnotation[] = [];
    let fullText = '';
    for (const run of runs) {
      const source = run.inlineContainers?.at(-1)?.sourceNode;
      const token = run.protectedToken;
      const variable = token ? variableDefinitions?.[token] : undefined;
      const text = token
        ? (variable?.display ?? source?.text ?? token)
        : run.text;
      if (!text) continue;
      const range = {
        start: fullText.length,
        end: fullText.length + text.length,
      };
      fullText += text;

      const inlineStyle = Object.assign(
        {} as TextStyle,
        ...(run.inlineContainers ?? [])
          .filter(wrapper => wrapper.sourceNode !== run.link?.sourceNode)
          .map(({ sourceNode: node }) => ({
            ...parseCssTextStyle(node.style, node.textStyle),
            ...resolveFormatStyle(node.format ?? node.textFormat, {
              includeScriptStyle: false,
            }),
          })),
      );
      const runColor =
        inlineStyle.color ??
        (!run.link && (run.style.color !== color || run.colorExplicit)
          ? run.style.color
          : undefined);
      const boldToken =
        token &&
        source?.hasUserStyle === false &&
        variable?.defaultBold !== false;
      const codecWeight = run.style.bold ? '700' : '400';
      const weight = boldToken
        ? '700'
        : (inlineStyle.fontWeight ??
          run.style.fontWeight ??
          (run.style.bold === baseline.bold ? style.fontWeight : codecWeight));
      const italic =
        (inlineStyle.fontStyle ?? (run.style.italic ? 'italic' : 'normal')) ===
        'italic';
      let runFontFamily = inlineStyle.fontFamily;
      if (!runFontFamily && run.style.fontFamily !== baseline.fontFamily) {
        runFontFamily = run.style.fontFamily;
      }
      // A loaded block face can be a PostScript name for a specific weight or
      // slant. Resolve inline overrides from the underlying family.
      if (italic !== baseline.italic || weight !== style.fontWeight) {
        runFontFamily ??= inheritedFontFamily;
      }
      const runStyle: InlineStyle = {
        fontFamily: runFontFamily
          ? resolveRenderFontFamily(context, runFontFamily, {
              fontWeight: weight,
              fontStyle: italic ? 'italic' : 'normal',
            })
          : undefined,
        fontWeight:
          weight !== style.fontWeight ? toNativeFontWeight(weight) : undefined,
        italic: italic !== baseline.italic ? italic : undefined,
        underline:
          run.style.underline !== baseline.underline
            ? run.style.underline
            : undefined,
        strikethrough:
          run.style.strikethrough !== baseline.strikethrough
            ? run.style.strikethrough
            : undefined,
        subscript: run.style.subscript || undefined,
        superscript: run.style.superscript || undefined,
        color:
          toNativeColor(runColor) ??
          (run.link ? EDITOR_LINK_STYLE.color : undefined),
        backgroundColor: toNativeColor(
          inlineStyle.backgroundColor ?? run.style.backgroundColor,
        ),
        fontSize:
          inlineStyle.fontSize ??
          (run.style.fontSize !== baseline.fontSize
            ? run.style.fontSize
            : undefined),
        letterSpacing: inlineStyle.letterSpacing ?? run.style.letterSpacing,
      };
      if (Object.values(runStyle).some(value => value !== undefined)) {
        styles.push({ range, style: runStyle });
      }

      if (run.link) {
        const { key, sourceNode: node, url } = run.link;
        if (disableLinkNavigation) continue;
        // Distinct source links may share or have an empty URL.
        const sourceKey = key ?? node ?? url;
        let id = linkTargets.get(sourceKey);
        if (!id) {
          const target = resolveLinkTarget({ node, url }, context);
          if (!target) continue;
          id = String(linkTargets.size);
          linkTargets.set(sourceKey, id);
          links.set(id, target);
        }
        const previous = annotations.at(-1);
        if (previous?.id === id && previous.range.end === range.start) {
          previous.range = { start: previous.range.start, end: range.end };
        } else {
          annotations.push({ id, kind: 'link', range });
        }
      }
    }
    let textAlign = style.textAlign;
    if (textAlign === 'start') textAlign = I18nManager.isRTL ? 'right' : 'left';
    if (textAlign === 'end') textAlign = I18nManager.isRTL ? 'left' : 'right';
    const defaultStyle: TextDefaults = {
      color: toNativeColor(style.color),
      fontFamily:
        style.fontFamily ??
        resolveRenderFontFamily(context, inheritedFontFamily, style),
      fontSize: baseline.fontSize,
      fontWeight,
      italic: baseline.italic,
      underline: baseline.underline,
      strikethrough: baseline.strikethrough,
      letterSpacing: style.letterSpacing,
      lineHeight: style.lineHeight || undefined,
      textAlign,
    };
    const content: StyledText = { text: fullText, styles, annotations };
    // iOS supplies its custom actions directly from NativeText.
    const accessibilityActions =
      Platform.OS === 'android'
        ? annotations.map(({ id, range }) => ({
            name: id,
            label: fullText.slice(range.start, range.end),
          }))
        : undefined;
    return { accessibilityActions, anchors, content, defaultStyle, links };
  }, [context, nodes, style]);
  const nativeRef = useRteAnchor(projection.anchors);
  const openLink = (id: string) => {
    const link = projection.links.get(id);
    if (link) context.onLinkPress(link);
  };
  return (
    <RichText
      ref={nativeRef}
      content={projection.content}
      defaultStyle={projection.defaultStyle}
      numberOfLines={numberOfLines}
      accessible
      accessibilityLabel={projection.content.text}
      accessibilityActions={projection.accessibilityActions}
      onAccessibilityAction={
        projection.accessibilityActions
          ? event => openLink(event.nativeEvent.actionName)
          : undefined
      }
      onLinkPress={({ id }) => openLink(id)}
    />
  );
}
