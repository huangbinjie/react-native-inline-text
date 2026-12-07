/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default heading and list wire-shape updates.
 */
import { isString } from 'es-toolkit';

import type { RichTextNode } from '../../editor/types';
import { parseCssTextStyle } from '../../editor/utils/textStyles';
import { HEADING_TEXT_STYLE_MAP } from './headingConstants';
import type { EditorTextBlockData, EditorTextHeadingTag } from './types';

export function hasHeadingTypographyOverride({
  heading,
  sourceNode,
  runs,
}: EditorTextBlockData): boolean {
  if (!heading) return false;
  const parentStyle = parseCssTextStyle(
    sourceNode?.style,
    sourceNode?.textStyle,
  );
  if (parentStyle.fontSize || parentStyle.fontWeight || parentStyle.lineHeight)
    return true;

  const preset = HEADING_TEXT_STYLE_MAP[heading];
  // Saved text resolves its own declarations over the parent heading.
  return Boolean(
    sourceNode?.children?.length &&
    runs.some(
      ({ style }) =>
        style.fontSize !== preset.fontSize ||
        style.lineHeight !== preset.lineHeight ||
        !style.bold,
    ),
  );
}

/**
 * 计算目标 heading 切换后 sourceNode 应该变成的形态。
 *
 * **前进 heading**（nextHeading != null）：保留 sourceNode 已有的 heading
 * type 字符串（'heading' / 'extended-heading' / 'katana-heading'）做 round-trip
 * 兼容；否则用默认 'heading'。tag 写成 nextHeading（'h1' 等）。
 *
 * **退出 heading**（nextHeading = null）：删 tag、type 写 'katana-paragraph'，
 * 防止 resolveTextBlockNodeShape / inferHeadingTagFromNode 还能从 sourceNode.tag
 * 把 heading 拉回来。
 */
export function applyHeadingToSourceNode(
  prevSourceNode: RichTextNode | undefined,
  nextHeading: EditorTextHeadingTag | null,
): RichTextNode | undefined {
  if (nextHeading) {
    const prevType = prevSourceNode?.type;
    const isHeadingType =
      isString(prevType) &&
      (prevType === 'heading' ||
        prevType === 'extended-heading' ||
        prevType === 'katana-heading');
    return {
      ...(prevSourceNode ?? {}),
      tag: nextHeading,
      type: isHeadingType ? prevType : 'heading',
      // Applying a preset replaces the parent typography, while runs keep
      // the other formatting such as color and italic.
      style: withoutHeadingTypography(prevSourceNode?.style),
      textStyle: withoutHeadingTypography(prevSourceNode?.textStyle),
    };
  }

  if (!prevSourceNode) {
    return undefined;
  }

  const nextSourceNode = { ...prevSourceNode };
  delete nextSourceNode.tag;
  nextSourceNode.type = 'katana-paragraph';
  return nextSourceNode;
}

function withoutHeadingTypography(css?: string) {
  return css?.replace(
    /(^|;)\s*(?:font-size|font-weight|line-height)\s*:[^;]*/gi,
    '$1',
  );
}
