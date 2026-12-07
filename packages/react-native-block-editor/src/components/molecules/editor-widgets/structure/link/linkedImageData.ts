/**
 * @author 黄斌杰
 * @date 2026-11-23
 * @description Preserve linked image document nodes in one selectable editor block.
 */
import type { WidgetRegistry } from '../../../editor/core/registry/WidgetRegistry';
import type { RichTextNode } from '../../../editor/types';
import { normalizeMediaNode } from '../../media/mediaData';
import { decodeImage, encodeImage } from '../../media/mediaSerialization';
import type { EditorImageBlockData } from '../../media/types';
import { inheritParagraphDecoratorPosition } from '../../shared/rteNodePosition';

export interface LinkedImageData extends EditorImageBlockData {
  linkNode?: RichTextNode;
}

export function matchesLinkedImage(
  node: RichTextNode,
  registry: WidgetRegistry,
) {
  if (node.type !== 'link' || node.children?.length !== 1) return false;
  const image = node.children[0];
  return registry.getByWireType(image.type ?? '', image)?.key === 'image';
}

export function decodeLinkedImage(
  linkNode: RichTextNode,
  paragraphFormat?: RichTextNode['format'],
): LinkedImageData {
  const image = linkNode.children![0];
  const positionedImage = paragraphFormat
    ? inheritParagraphDecoratorPosition(
        image.type === 'media' ? normalizeMediaNode(image) : image,
        paragraphFormat,
      )
    : image;
  return { ...decodeImage(positionedImage), linkNode };
}

export function decodeLinkableImage(node: RichTextNode): LinkedImageData {
  return node.type === 'link' ? decodeLinkedImage(node) : decodeImage(node);
}

export function getLinkedImageData({
  linkNode: _linkNode,
  ...image
}: LinkedImageData): EditorImageBlockData {
  return image;
}

export function encodeLinkedImage(data: LinkedImageData): RichTextNode {
  const image = encodeImage(getLinkedImageData(data));
  if (!data.linkNode) return image;
  return { ...data.linkNode, children: [image] };
}
