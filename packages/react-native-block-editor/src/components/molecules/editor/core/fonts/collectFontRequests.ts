/**
 * Collect only the font faces used by this document; preserve node overrides.
 * @author Bin Huang
 * @date 2026-10-09
 */
import type { TextStyle } from 'react-native';

import type { RichTextNode } from '../../types';
import { parseCssTextStyle, resolveFormatStyle } from '../../utils/textStyles';
import type { FontRequest } from './fontRuntime';

/** 'bold' → 700；其余按数值解析，缺省/非法回退 400（与 inherited 缺省合并）。 */
function toNumericWeight(
  weight: TextStyle['fontWeight'] | undefined,
  inheritedWeight?: number,
): number {
  if (weight === 'bold') return 700;
  return Number.parseInt(String(weight ?? inheritedWeight ?? 400), 10) || 400;
}

export function collectFontRequests(
  nodes: readonly RichTextNode[],
  defaultFamily?: string,
  defaultStyle?: Pick<TextStyle, 'fontWeight' | 'fontStyle'>,
): FontRequest[] {
  const requests = new Map<string, FontRequest>();
  const visit = (node: RichTextNode, inherited: FontRequest) => {
    const css = {
      ...parseCssTextStyle(node.style, node.textStyle),
      ...resolveFormatStyle(node.format ?? node.textFormat),
    };
    const request = {
      family: css.fontFamily ?? inherited.family,
      weight: toNumericWeight(css.fontWeight, inherited.weight),
      italic: css.fontStyle
        ? css.fontStyle === 'italic'
        : (inherited.italic ?? false),
    };
    requests.set(JSON.stringify(request), request);
    node.children?.forEach(child => visit(child, request));
  };
  const inherited = {
    family: defaultFamily,
    weight: toNumericWeight(defaultStyle?.fontWeight),
    italic: defaultStyle?.fontStyle === 'italic',
  };
  nodes.forEach(node => visit(node, inherited));
  return [...requests.values()];
}
