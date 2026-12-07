/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Shared render-only horizontalrule projection and existing Divider registration.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import DividingLineLineSvg from "../../../../../assets/svgs/icons/editor/dividing_line_line.svg";
import {
  createRteWidgetDefinition,
  useRteWidget,
} from "../../../editor/runtime";
import { colors } from "../../../../../themes/appTheme";

import { useDefaultWidgetStyles } from '../../shared/defaultWidgetStyles';
import { decodeSourceNode, encodeSourceNode } from '../../shared/sourceNode';
import { getHorizontalRuleContainerStyle } from './horizontalRuleRendering';
import { getHorizontalRuleSelectionMenu } from './horizontalRuleSelectionMenu';

export function HorizontalRuleWidget() {
  const { node } = useRteWidget();
  const widgetStyles = useDefaultWidgetStyles();
  // Web origin/release: apps/web-common/components-ui/lexical/nodes/
  // horizontalRule/HorizontalRuleServerView.tsx:25-28. The wire field is color,
  // not dividerColor. Empty color skips the theme and leaves the CSS/native default.
  const color =
    (typeof node.color === 'string' ? node.color : undefined) ??
    widgetStyles.dividerColor ??
    colors.shades[300];
  return (
    <View
      nativeID={node.id ?? undefined}
      testID="rte-horizontalrule"
      style={[styles.wrapper, getHorizontalRuleContainerStyle(node)]}
    >
      <View
        testID="rte-horizontalrule-line"
        style={[styles.line, color ? { backgroundColor: color } : null]}
      />
    </View>
  );
}

export const dividerWidgetDefinition = createRteWidgetDefinition({
  key: 'divider',
  wireType: 'horizontalrule',
  wireTypes: ['horizontalrule', 'horizontal-rule', 'divider', 'hr'],
  decode: decodeSourceNode,
  encode: encodeSourceNode,
  component: HorizontalRuleWidget,
  selectionMenu: context => getHorizontalRuleSelectionMenu(context),
  toHtml: () => '<hr />',
  insert: {
    key: 'divider',
    group: 'tools',
    order: 40,
    description: 'Insert a horizontal divider',
    icon: DividingLineLineSvg,
    label: 'Divider',
    sourceNode: { type: 'horizontalrule' },
  },
});

// Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:184-209.
// The hr adds 2px vertical padding inside the wrapper's 7px padding and margin.
const styles = StyleSheet.create({
  wrapper: { marginVertical: 7, paddingVertical: 9 },
  line: { width: '100%', height: 1, backgroundColor: colors.shades[300] },
});
