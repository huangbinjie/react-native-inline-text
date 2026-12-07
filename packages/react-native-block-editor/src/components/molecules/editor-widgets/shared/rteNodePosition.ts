/**
 * @author 黄斌杰
 * @date 2026-11-18
 * @description Web RTE block positions and legacy float migration (KAT-12595).
 */
import type {
  RteBusinessWidgetData,
  WidgetBlockAlignment,
} from '../../editor/runtime';
import type { RichTextNode } from '../../editor/types';

// Web #17868: lexical/utils/version/mapLegacyPosition.ts and KAT-12595.
// Keep legacy product banners below v3 so Web still converts their listing type.
const POSITIONED_NODE_VERSION: Readonly<Record<string, number>> = {
  media: 2,
  'cta-button': 2,
  'post-event-description': 2,
  'event-info-banner': 2,
  'lineup-info-banner': 3,
  'show-product-banner': 2,
  'product-carousel': 2,
  'promotional-banner': 5,
  'share-and-earn': 4,
  'media-carousel': 1,
  'ticket-banner': 1,
  'ticket-all': 1,
  'event-media': 1,
  'event-merchandise-banner': 1,
  'merchandise-all': 1,
  'post-product-variant-list': 1,
  'katana-table': 1,
  horizontalrule: 1,
  'collapsible-container': 2,
  'tabs-container': 1,
  'layout-container': 1,
};

export function resolveRteNodePosition(node: RichTextNode): string {
  const version = POSITIONED_NODE_VERSION[node.type ?? ''];
  if (
    version > 1 &&
    node.type !== 'collapsible-container' &&
    (node.version || 1) === 1
  ) {
    if (node.position === 'left') return 'float-left';
    if (node.position === 'right') return 'float-right';
  }
  return (
    node.position ||
    (node.width == null || node.width === '' || node.width === '100%'
      ? 'center'
      : 'left')
  );
}

export function inheritParagraphDecoratorPosition(
  node: RichTextNode,
  format: RichTextNode['format'],
): RichTextNode {
  const alignment =
    format === 'start' ? 'left' : format === 'end' ? 'right' : format;
  const position = resolveRteNodePosition(node);
  return (alignment === 'left' ||
    alignment === 'center' ||
    alignment === 'right') &&
    position !== 'float-left' &&
    position !== 'float-right'
    ? { ...node, position: alignment }
    : node;
}

export function normalizeRteNodePosition(node: RichTextNode): RichTextNode {
  const version = POSITIONED_NODE_VERSION[node.type ?? ''];
  return version
    ? {
        ...node,
        position: resolveRteNodePosition(node),
        version: Math.max(version, node.version || 1),
      }
    : node;
}

export function createLegacyPositionAdapter(
  normalizeNode?: (node: RichTextNode) => RichTextNode,
): WidgetBlockAlignment<RteBusinessWidgetData> {
  return {
    getPosition: ({ sourceNode }) => resolveRteNodePosition(sourceNode),
    applyPosition(data, position) {
      const { sourceNode } = data;
      if (
        sourceNode.position &&
        resolveRteNodePosition(sourceNode) === position
      )
        return data;
      return {
        ...data,
        sourceNode: {
          ...normalizeRteNodePosition(
            normalizeNode?.(sourceNode) ?? sourceNode,
          ),
          position,
        },
      };
    },
  };
}

export function rteNodeAlignSelf(
  node: RichTextNode,
): 'flex-start' | 'flex-end' | 'center' | undefined {
  const position = resolveRteNodePosition(node);
  if (position === 'left' || position === 'float-left') return 'flex-start';
  if (position === 'right' || position === 'float-right') return 'flex-end';
  if (position === 'center') return 'center';
}
