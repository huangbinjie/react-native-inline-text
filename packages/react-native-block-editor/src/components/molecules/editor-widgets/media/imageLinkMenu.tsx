/**
 * @author 黄斌杰
 * @date 2026-11-23
 * @description Image links use the current editor profile's existing link drawer.
 */
import React from 'react';

import EditLinkIcon from "../../../../assets/svgs/icons/file/link_line.svg";
import UnlinkIcon from "../../../../assets/svgs/icons/file/unlink_line.svg";

import type {
  WidgetMenuContext,
  WidgetMenuItem,
} from '../../editor/core/selection-menu/types';
import { EditorLinkDrawer } from '../../editor/core/text/drawers/EditorLinkDrawer';
import { readLinkUrl } from '../structure/link/linkCodec';
import type { LinkedImageData } from '../structure/link/linkedImageData';

export function getImageLinkMenu(
  context: WidgetMenuContext<LinkedImageData>,
): WidgetMenuItem[] {
  const { getData, getRootBlockInstances, presentDrawer, updateData } = context;
  if (!presentDrawer || !getRootBlockInstances) return [];
  const LinkDrawer = context.linkDrawer ?? EditorLinkDrawer;
  const hasLink = Boolean(getData()?.linkNode);

  // Web origin/release: lexical/plugin/media/float/FloatingMediaNodeEditorLinkControls.tsx:33–90.
  const items: WidgetMenuItem[] = [
    {
      key: hasLink ? 'edit-image-link' : 'add-image-link',
      label: hasLink ? 'Edit link' : 'Add link',
      icon: EditLinkIcon,
      onPress: () => {
        const sourceNode = getData()?.linkNode;
        presentDrawer(props => (
          <LinkDrawer
            {...props}
            draft={{
              text: '',
              url: sourceNode ? readLinkUrl(sourceNode) : '',
              sourceNode,
            }}
            getRootBlockInstances={getRootBlockInstances}
            hideTextField
            isEditing={Boolean(sourceNode)}
            onSubmit={({ sourceNode: nextLink, url }) => {
              updateData(current => ({
                ...current,
                linkNode: nextLink ?? {
                  ...current.linkNode,
                  type: 'link',
                  version: current.linkNode?.version ?? 1,
                  url,
                },
              }));
              props.onClose();
            }}
          />
        ));
      },
    },
  ];
  if (hasLink) {
    items.push({
      key: 'remove-image-link',
      label: 'Remove link',
      icon: UnlinkIcon,
      onPress: () => {
        updateData(current => ({ ...current, linkNode: undefined }));
      },
    });
  }
  return items;
}
