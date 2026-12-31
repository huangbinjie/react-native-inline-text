/**
 * Declarative Widget menus and block-bound editing actions.
 * @author Bin Huang
 * @date 2026-10-08
 */
import type { TFunction } from 'i18next';
import type React from 'react';
import type { SvgProps } from 'react-native-svg';

import type { RteDrawerRenderer } from '../../RtePortal';
import type { EditorBlock } from '../../edit/types';
import type { RichTextNode } from '../../types';
import type { EditorLinkDrawerProps } from '../context/RteEditorUiContext';
import type { BlockInstance } from '../runtime/BlockInstance';

export interface WidgetMenuContext<TData = unknown> {
  readonly blockId: string;
  /** Width available to the selected block inside the editor. */
  readonly contentWidth?: number;
  measureBlockHeight?: (onMeasured: (height: number) => void) => void;
  readonly canRemove: boolean;
  t: TFunction;
  getData(): TData | undefined;
  /** Read the root block instances even when the selected widget is nested. */
  getRootBlockInstances?: () => readonly BlockInstance<EditorBlock>[];
  updateData(updater: (current: TData) => TData): boolean;
  remove(): boolean;
  closeMenu(): void;
  /** Mount a widget-owned drawer in the current editor screen. */
  presentDrawer?: (render: RteDrawerRenderer) => void;
  linkDrawer?: React.ComponentType<EditorLinkDrawerProps>;
  insertLineAbove?: () => void;
  insertLineBelow?: () => void;
}

export interface WidgetCornerControl {
  icon: React.ComponentType<SvgProps>;
  label: string;
  disabled?: boolean;
  checked?: boolean;
  destructive?: boolean;
  onPress(): void;
}

export interface WidgetResizeSize {
  width: number;
  height: number;
}

/** A dimension to store after converting points on the editor side. */
export type WidgetResizeValue = number | `${number}%`;

export type WidgetResizeValues = Record<
  keyof WidgetResizeSize,
  WidgetResizeValue
>;

export interface WidgetResizeLayout extends WidgetResizeSize {
  /** Per-frame constraints override the static widget defaults. */
  handleDirection?: WidgetResizeDirection;
  minWidth?: number;
  alignSelf: 'flex-start' | 'center' | 'flex-end';
}

export type WidgetResizeFrameLayout = Omit<WidgetResizeLayout, 'height'> & {
  /** Omit for content whose height is determined by layout. */
  height?: number;
};

export const WIDGET_RESIZE_DIRECTION = {
  BOTH: 'both',
  HORIZONTAL: 'horizontal',
  VERTICAL: 'vertical',
} as const;

export type WidgetResizeDirection =
  (typeof WIDGET_RESIZE_DIRECTION)[keyof typeof WIDGET_RESIZE_DIRECTION];

// Web: lexical/constants/alignment/LexicalNodeAlignment.ts:1-10.
export const RTE_NODE_POSITION = {
  LEFT: 'left',
  CENTER: 'center',
  RIGHT: 'right',
  FLOAT_LEFT: 'float-left',
  FLOAT_RIGHT: 'float-right',
} as const;

export type RteNodePosition =
  (typeof RTE_NODE_POSITION)[keyof typeof RTE_NODE_POSITION];

export interface WidgetBlockAlignment<TData> {
  getPosition?(data: TData): string | null | undefined;
  applyPosition(data: TData, position: RteNodePosition): TData;
}

export interface WidgetResize<TData> {
  /** Defaults to both axes. Single-axis widgets get only the two edge handles. */
  direction?: WidgetResizeDirection;
  minWidth?: number;
  /** Override standard source-node position reads and writes. */
  alignment?: WidgetBlockAlignment<TData>;
  /** Visible bounds in points within the containing document. */
  getLayout(
    node: RichTextNode,
    contentWidth: number,
    data?: TData,
  ): WidgetResizeFrameLayout | undefined;
  /**
   * Percentage basis in points for each axis. An omitted axis is stored in
   * points. With no callback, width uses the content width and height uses points.
   */
  getSizeBasis?(data: TData, contentWidth: number): Partial<WidgetResizeSize>;
  /** Map normalized dimensions to the node's fields. */
  applySize(data: TData, size: WidgetResizeValues): TData;
}

export const WIDGET_CONTROL = {
  DRAG: 'drag',
  MENU: 'menu',
} as const;

export interface WidgetSelectionControls {
  /** Show the shared drag handle for this widget. */
  dragHandle?: boolean;
  topLeft?: WidgetCornerControl | typeof WIDGET_CONTROL.DRAG | false;
  topRight?: WidgetCornerControl | false;
  bottomLeft?: WidgetCornerControl | typeof WIDGET_CONTROL.MENU | false;
  bottomRight?: WidgetCornerControl | false;
}

interface MenuItemBase {
  key: string;
  label: string;
  icon?: React.ComponentType<SvgProps>;
  disabled?: boolean;
  checked?: boolean;
  destructive?: boolean;
  separatorBefore?: boolean;
}

export type WidgetMenuItem = MenuItemBase &
  (
    | { children: readonly WidgetMenuItem[]; onPress?: never }
    | { children?: never; onPress: () => void | Promise<void> }
  );

export type WidgetSelectionMenu<TData = unknown> = (
  context: WidgetMenuContext<TData>,
) => readonly WidgetMenuItem[];
