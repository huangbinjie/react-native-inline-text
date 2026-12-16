/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description External list markers and quote decoration around the shared native input.
 */
import React, { useMemo } from 'react';
import { StyleSheet, Text, type TextStyle, View } from 'react-native';

import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";
import type { EditorTextBlock } from "./types";
import { colors, sizes } from "../../../../themes/appTheme";

import { useOptionalRteHost } from '../../editor/core/context/RteHostContext';
import { useRteFontResolver } from '../../editor/core/fonts/useRteFontResources';
import { EDITOR_TEXT_INPUT_MIN_HEIGHT } from '../../editor/core/text/constants';
import { getEditorNativeTextStyle } from '../../editor/core/text/text-styles';
import type { EditorTextStyle } from '../../editor/edit/types';
import {
  formatOrderedListMarker,
  getListMarkerColumnWidth,
  getListMarkerDepth,
  getListRowIndent,
  getUnorderedListMarker,
} from './listMarkers';

const QUOTE_BAR_ALIGN_PADDING_TOP_BY_FONT_SIZE: Record<number, number> = {
  30: 0,
  20: 0,
  16: 4,
  14: 4,
  12: 2,
};

const QUOTE_BAR_ALIGN_PADDING_TOP_DEFAULT = 4;

function getQuoteBarVerticalAlignPadding(block: EditorTextBlock): number {
  if (block.data.heading != null) {
    const headingStyle = HEADING_TEXT_STYLE_MAP[block.data.heading];
    if (headingStyle?.fontSize != null) {
      return (
        QUOTE_BAR_ALIGN_PADDING_TOP_BY_FONT_SIZE[headingStyle.fontSize] ??
        QUOTE_BAR_ALIGN_PADDING_TOP_DEFAULT
      );
    }
  }

  const inlineFontSize = block.data.style?.fontSize;
  if (inlineFontSize != null) {
    return (
      QUOTE_BAR_ALIGN_PADDING_TOP_BY_FONT_SIZE[inlineFontSize] ??
      QUOTE_BAR_ALIGN_PADDING_TOP_DEFAULT
    );
  }

  return QUOTE_BAR_ALIGN_PADDING_TOP_DEFAULT;
}

function QuoteShellIfActive({
  block,
  children,
}: {
  block: EditorTextBlock;
  children: React.ReactNode;
}) {
  const activeStyle = useMemo(
    () =>
      block.data.blockQuote === true
        ? [
            styles.quoteShellActive,
            { paddingTop: getQuoteBarVerticalAlignPadding(block) },
          ]
        : null,
    [block],
  );

  return <View style={activeStyle}>{children}</View>;
}

function ListMarkerIfActive({
  block,
  listIndex,
  listMarkerIndent,
  listMarkerWidth,
  sizeStyle,
  textStyle,
  paragraphMinHeight,
  children,
}: {
  block: EditorTextBlock;
  listIndex: number | null;
  listMarkerIndent?: number;
  listMarkerWidth?: number;
  sizeStyle: EditorTextStyle;
  textStyle?: import('react-native').TextStyle;
  paragraphMinHeight?: number;
  children: React.ReactNode;
}) {
  const isList = Boolean(block.data.listType) && block.data.listHost !== true;
  const listDepth = getListMarkerDepth(
    block.data.listLevel,
    block.data.sourceNode?.indent,
  );
  const markerText = !isList
    ? ''
    : block.data.listType === 'number'
      ? formatOrderedListMarker(listDepth, listIndex ?? 1)
      : getUnorderedListMarker(listDepth);
  const nativeSizeStyle = getEditorNativeTextStyle(sizeStyle);
  const host = useOptionalRteHost();
  const family =
    nativeSizeStyle.fontFamily ??
    textStyle?.fontFamily ??
    host?.defaultFontFamily;
  const resolveFontFamily = useRteFontResolver([
    { family, weight: sizeStyle.bold ? 700 : 400, italic: sizeStyle.italic },
  ]);
  const markerLineHeight = Math.max(
    EDITOR_TEXT_INPUT_MIN_HEIGHT,
    nativeSizeStyle.lineHeight ?? EDITOR_TEXT_INPUT_MIN_HEIGHT,
  );
  const baseMarkerStyle = isList
    ? styles.listMarkerSlot
    : styles.listMarkerSlotCollapsed;
  const markerStyle = [
    styles.listMarker,
    textStyle,
    {
      // Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:197-202 only overrides marker color;
      // marker typography inherits its list item's font, not a fixed monospace face.
      fontFamily: resolveFontFamily(family, nativeSizeStyle),
      fontWeight: nativeSizeStyle.fontWeight,
      fontStyle: nativeSizeStyle.fontStyle,
      fontSize: nativeSizeStyle.fontSize,
      lineHeight: markerLineHeight,
      width: isList
        ? (listMarkerWidth ?? getListMarkerColumnWidth(markerText))
        : 0,
    },
  ];
  const listLevel =
    typeof block.data.listLevel === 'number'
      ? Math.max(0, Math.floor(block.data.listLevel))
      : typeof block.data.sourceNode?.indent === 'number'
        ? Math.max(0, Math.floor(block.data.sourceNode.indent))
        : 0;

  return (
    <View
      style={[
        styles.listRow,
        isList && listLevel > 0
          ? {
              paddingLeft: listMarkerIndent ?? getListRowIndent(listLevel),
            }
          : null,
      ]}
    >
      <View
        style={[
          baseMarkerStyle,
          isList
            ? {
                minHeight: markerLineHeight,
                minWidth:
                  listMarkerWidth ?? getListMarkerColumnWidth(markerText),
              }
            : null,
        ]}
      >
        {isList && paragraphMinHeight === undefined && (
          <Text numberOfLines={1} style={markerStyle}>
            {markerText}
          </Text>
        )}
      </View>
      <View
        style={[
          styles.listContent,
          paragraphMinHeight === undefined
            ? undefined
            : { minHeight: paragraphMinHeight },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export function TextBlockFrame({
  block,
  children,
  sizeStyle,
  textStyle,
  paragraphMinHeight,
  listIndex,
  listMarkerIndent,
  listMarkerWidth,
}: {
  block: EditorTextBlock;
  children: React.ReactNode;
  sizeStyle: EditorTextStyle;
  textStyle?: TextStyle;
  paragraphMinHeight?: number;
  listIndex: number | null;
  listMarkerIndent?: number;
  listMarkerWidth?: number;
}) {
  return (
    <QuoteShellIfActive block={block}>
      <ListMarkerIfActive
        block={block}
        sizeStyle={sizeStyle}
        textStyle={textStyle}
        paragraphMinHeight={paragraphMinHeight}
        listIndex={listIndex}
        listMarkerIndent={listMarkerIndent}
        listMarkerWidth={listMarkerWidth}
      >
        {children}
      </ListMarkerIfActive>
    </QuoteShellIfActive>
  );
}
const styles = StyleSheet.create({
  quoteShellActive: {
    borderLeftWidth: 3,
    borderLeftColor: colors.shades[300],
    paddingLeft: sizes.sm,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
  },
  listMarkerSlot: {
    alignSelf: 'stretch',
    marginRight: sizes.xs,
  },
  listMarkerSlotCollapsed: {
    width: 0,
    marginRight: 0,
    overflow: 'hidden',
  },
  listMarker: {
    color: colors.shades[700],
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    paddingTop: 0,
  },
  listContent: {
    alignSelf: 'stretch',
    flex: 1,
    minHeight: EDITOR_TEXT_INPUT_MIN_HEIGHT,
  },
});
