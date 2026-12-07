/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Native input projection and feedback for default text nodes.
 */
import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";
import { parseEnrichedHtmlToTextBlock } from "./nativeTextCodec";
import type {
  EditorTextBlockData,
  EditorTextHeadingTag,
} from "./types";
import {
  EDITOR_TEXT_LINE_HEIGHT,
  getEditorParagraphLineHeight,
} from "../../editor/constants";
import { DEFAULT_EDITOR_TEXT_STYLE } from "../../editor/core/text/constants";
import type { EditorTextStyle } from "../../editor/edit/types";
import { restoreEditorLineHeightFromBlockStyle } from "../../editor/serialization/html-runs";

export function getTextBlockInputTextStyle(
  style: EditorTextStyle,
  heading: EditorTextHeadingTag | null | undefined,
  isList = false,
  hasTypographyOverride = false,
): EditorTextStyle {
  const headingStyle =
    heading && !hasTypographyOverride ? HEADING_TEXT_STYLE_MAP[heading] : null;
  const normalizeLineHeight = (lineHeight?: number) => {
    const resolvedLineHeight =
      lineHeight ??
      DEFAULT_EDITOR_TEXT_STYLE.lineHeight ??
      EDITOR_TEXT_LINE_HEIGHT;
    if (isList) return Math.max(resolvedLineHeight, EDITOR_TEXT_LINE_HEIGHT);
    return heading
      ? resolvedLineHeight
      : getEditorParagraphLineHeight(style.fontSize, lineHeight);
  };

  if (headingStyle) {
    return {
      ...style,
      bold: true,
      color: (headingStyle.color as string) ?? style.color,
      fontSize: headingStyle.fontSize ?? style.fontSize,
      lineHeight: normalizeLineHeight(
        headingStyle.lineHeight ?? style.lineHeight,
      ),
      align: style.align,
    };
  }

  return {
    ...style,
    // Native adds the bold trait via each run's <b> when a heading has
    // overrides. A bold input base would also affect explicitly plain runs.
    bold: heading && hasTypographyOverride ? false : style.bold,
    // heading 退出到 quote/list 后，heading 字段会变成 null，但自定义的
    // fontSize/lineHeight 仍可能保留。不能无条件回退 Body lineHeight，否则
    // 会出现「字号是 Title、行高是 Body」导致 native 输入内容被裁切。
    lineHeight: normalizeLineHeight(style.lineHeight),
  };
}

export function mergeListLevelMetadata(
  data: EditorTextBlockData,
): EditorTextBlockData {
  if (data.listType == null) {
    return data;
  }

  const listLevel = data.listLevel ?? data.sourceNode?.indent ?? 0;

  return {
    ...data,
    listLevel,
    listHost: data.listHost && data.text.length === 0 ? true : undefined,
    sourceNode: { ...(data.sourceNode ?? {}), indent: listLevel },
  };
}

export function mergeTextWidgetHtmlData(
  currentData: EditorTextBlockData,
  html: string,
): EditorTextBlockData {
  const parsed = parseEnrichedHtmlToTextBlock(
    html,
    currentData.style,
    currentData.runs,
  );
  const nextData = {
    ...currentData,
    runs: restoreEditorLineHeightFromBlockStyle(parsed.runs, currentData.style),
    text: parsed.text,
  };

  if (currentData.listType != null) {
    const listLevel =
      currentData.listLevel ?? currentData.sourceNode?.indent ?? 0;

    return {
      ...nextData,
      listLevel,
      listHost:
        currentData.listHost && parsed.text.length === 0 ? true : undefined,
      sourceNode: { ...(currentData.sourceNode ?? {}), indent: listLevel },
    };
  }

  return {
    ...nextData,
    sourceNode:
      parsed.indent > 0 || currentData.sourceNode
        ? { ...(currentData.sourceNode ?? {}), indent: parsed.indent }
        : undefined,
  };
}
