/**
 * Sortable block source, preview and drop indicator styles.
 * @author Bin Huang
 * @date 2026-11-03
 */
import { StyleSheet } from 'react-native';

import { action } from "../../../../themes/designTheme";
import { alpha } from "../../../../utils/data/color";

import {
  EDITOR_BLOCK_DRAG_OPACITY,
  EDITOR_BLOCK_SELECTION_BORDER,
} from '../constants';

export const sortableBlockStyles = StyleSheet.create({
  item: { position: 'relative', width: '100%' },
  raisedControls: { zIndex: 1 },
  preview: {
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: EDITOR_BLOCK_SELECTION_BORDER.borderRadius,
    // Figma jgAf8GWgnYR9VZVHhiMG0y, node 16285:8984.
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 1,
        blurRadius: 11,
        spreadDistance: 0,
        // Compensate the lifted block opacity to retain Figma's final shadow strength.
        color: alpha(action.primary, 0.25 / EDITOR_BLOCK_DRAG_OPACITY),
      },
    ],
  },
  previewBorder: {
    ...StyleSheet.absoluteFill,
    ...EDITOR_BLOCK_SELECTION_BORDER,
  },
  dropLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: '#3379F7',
    top: -1,
  },
});
