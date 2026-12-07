/**
 * @author 黄斌杰
 * @date 2026-12-04
 * @description Default carousel URL and host-defined link presentation contract.
 */
import type { RichTextNode } from '../../../editor/types';
import { sanitizeUrl } from '../../../editor/utils/common';

export const CAROUSEL_LINK_ACTION = {
  NONE: 'none',
  URL: 'link-to-webpage',
} as const;

export type CarouselLinkPresentation =
  | { kind: 'plain' }
  | { kind: 'hidden' }
  | { kind: 'message'; message: string }
  | { kind: 'url'; url: string };

export type ResolveCarouselLink = (
  link: RichTextNode,
) => CarouselLinkPresentation;

export function readCarouselLinkUrl(link: RichTextNode): string {
  const url = link.url === undefined ? link.href : link.url;
  return typeof url === 'string' ? url : '';
}

export function isOrdinaryCarouselLink(link: RichTextNode): boolean {
  return (
    !link.action ||
    link.action === CAROUSEL_LINK_ACTION.URL ||
    link.action === CAROUSEL_LINK_ACTION.NONE
  );
}

export const resolveOrdinaryCarouselLink: ResolveCarouselLink = link => {
  const url = sanitizeUrl(readCarouselLinkUrl(link).trim());
  return isOrdinaryCarouselLink(link) &&
    link.action !== CAROUSEL_LINK_ACTION.NONE &&
    url !== '#'
    ? { kind: 'url', url }
    : { kind: 'plain' };
};
