/**
 * Widget-owned drawer action, independent of the floating menu lifecycle.
 * @author Bin Huang
 * @date 2026-10-08
 */
import React from 'react';

import {
  hideDrawer,
  showDrawer,
} from "../../app-drawer/DrawerContext";
import {
  type MediaEditData,
  MediaEditForm,
} from "./MediaEditForm";
import type { WidgetMenuContext } from "../../editor/core/selection-menu/types";
import { AppKeyboardAwareScrollView } from "../../keyboard-accessories/AppKeyboardAwareScrollView";

export function openMediaEditDrawer(
  context: WidgetMenuContext<MediaEditData>,
  kind: 'image' | 'video',
) {
  const data = context.getData();
  if (!data) return;
  showDrawer({
    title: context.t('event:EditMedia'),
    height: null,
    container: AppKeyboardAwareScrollView,
    children: (
      <MediaEditForm
        initialData={data}
        kind={kind}
        onCancel={hideDrawer}
        onSave={patch => {
          if (Object.keys(patch).length)
            context.updateData(latest => ({ ...latest, ...patch }));
          hideDrawer();
        }}
      />
    ),
  });
}
