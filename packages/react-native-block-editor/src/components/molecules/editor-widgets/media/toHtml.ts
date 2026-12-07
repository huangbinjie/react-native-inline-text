/**
 * @author binmax
 * @date 2026-09-07
 * @description HTML export owned by the built-in media widgets.
 */
import { isNumber, isString } from 'es-toolkit';

import type {
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from "../../editor/core/registry/types";
import { resolveMediaDisplayDimensions } from "../../editor/utils/mediaDimensions";

import {
  MEDIA_COVER_FIELDS,
  presentMediaField,
  readStoredMediaSrc,
} from './mediaData';

const EMAIL_IMAGE_STYLE = 'display:block;max-width:100%;height:auto;';

export function serializeMediaWidgetToHtml(
  node: WidgetRaw,
  context: WidgetHtmlSerializeContext,
): string {
  const src = readStoredMediaSrc(node);
  if (!/^https?:\/\//i.test(src)) return '';
  const baseWidth = node.mediaWidth ?? node.baseWidth;
  const baseHeight = node.mediaHeight ?? node.baseHeight;

  const alt = node.altText ?? node.caption ?? node.title ?? '';
  // Web wire dimensions remain percentage/px strings when exporting to HTML.
  const width = isNumber(node.width) ? `${node.width}px` : node.width;
  const widthStyle =
    isString(width) && /^\d+(?:\.\d+)?(?:%|px)$/.test(width)
      ? `width:${width};`
      : '';
  const dimensions = resolveMediaDisplayDimensions(
    {
      baseWidth: isNumber(baseWidth) ? baseWidth : undefined,
      baseHeight: isNumber(baseHeight) ? baseHeight : undefined,
      width: isString(width) ? width : undefined,
      height: isString(node.height) ? node.height : undefined,
    },
    100,
  );
  const hasPercentBox =
    isString(width) &&
    width.endsWith('%') &&
    isString(node.height) &&
    node.height.endsWith('%') &&
    isNumber(baseWidth) &&
    baseWidth > 0 &&
    isNumber(baseHeight) &&
    baseHeight > 0;
  const ratioStyle = hasPercentBox
    ? `aspect-ratio:${dimensions.width}/${dimensions.height};object-fit:${node.mediaFit === 'fit' ? 'contain' : 'cover'};`
    : '';
  const style = EMAIL_IMAGE_STYLE + widthStyle + ratioStyle;

  if (node.mediaType === 'VIDEO') {
    const coverField = presentMediaField(node, MEDIA_COVER_FIELDS);
    const cover = coverField ? node[coverField] : undefined;
    const poster =
      isString(cover) && /^https?:\/\//i.test(cover)
        ? context.serializeAttribute('poster', cover)
        : '';
    return `<video${context.serializeAttribute('src', src)}${poster}${context.serializeAttribute('alt', alt)}${context.serializeAttribute('style', style)} controls></video>`;
  }

  return `<img${context.serializeAttribute('src', src)}${context.serializeAttribute('alt', alt)}${context.serializeAttribute('style', style)} />`;
}
