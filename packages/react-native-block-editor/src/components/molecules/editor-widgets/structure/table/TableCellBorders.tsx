/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Native View border properties, with one shared stroke at cell boundaries.
 */
import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { TABLE_BORDER_SIDES, type TableBorder } from './tableCellRendering';

export function TableCellBorders({
  borders,
  width,
  height,
}: {
  borders: Record<(typeof TABLE_BORDER_SIDES)[number], TableBorder>;
  width: number;
  height: number;
}) {
  // Native borders are drawn inside their View. Expand by half a stroke so
  // adjacent cells paint the same shared boundary instead of two parallel lines.
  const frame = {
    left: -borders.left.width / 2,
    top: -borders.top.width / 2,
    width: width + (borders.left.width + borders.right.width) / 2,
    height: height + (borders.top.width + borders.bottom.width) / 2,
  };
  const sameStyle = TABLE_BORDER_SIDES.every(
    side => borders[side].style === borders.top.style,
  );
  // iOS dashed/dotted drawing also requires uniform widths and colors.
  const uniformStroke = TABLE_BORDER_SIDES.every(
    side =>
      borders[side].width === borders.top.width &&
      borders[side].color === borders.top.color,
  );
  if (
    sameStyle &&
    (nativeBorderStyle(borders.top.style) === 'solid' || uniformStroke)
  ) {
    return (
      <View
        pointerEvents="none"
        testID="rte-table-cell-borders"
        style={[
          styles.overlay,
          frame,
          {
            borderStyle: nativeBorderStyle(borders.top.style),
            borderTopWidth: borders.top.width,
            borderRightWidth: borders.right.width,
            borderBottomWidth: borders.bottom.width,
            borderLeftWidth: borders.left.width,
            borderTopColor: borders.top.color,
            borderRightColor: borders.right.color,
            borderBottomColor: borders.bottom.color,
            borderLeftColor: borders.left.color,
          },
        ]}
      />
    );
  }
  // RN exposes a single borderStyle per View. Clip a uniformly bordered View
  // to each edge when styles differ or a dashed stroke is not uniform.
  const clips = {
    top: { left: 0, top: 0, width: frame.width, height: borders.top.width },
    right: {
      left: frame.width - borders.right.width,
      top: 0,
      width: borders.right.width,
      height: frame.height,
    },
    bottom: {
      left: 0,
      top: frame.height - borders.bottom.width,
      width: frame.width,
      height: borders.bottom.width,
    },
    left: { left: 0, top: 0, width: borders.left.width, height: frame.height },
  };
  return (
    <View
      pointerEvents="none"
      testID="rte-table-cell-borders"
      style={[styles.overlay, frame]}
    >
      {TABLE_BORDER_SIDES.map(side => {
        const border = borders[side];
        if (border.width === 0) return null;
        const clip = clips[side];
        return (
          <View
            key={side}
            testID={`rte-table-border-${side}`}
            style={[styles.clip, clip]}
          >
            <View
              style={{
                position: 'absolute',
                left: -clip.left,
                top: -clip.top,
                width: frame.width,
                height: frame.height,
                borderWidth: border.width,
                borderColor: border.color,
                borderStyle: nativeBorderStyle(border.style),
              }}
            />
          </View>
        );
      })}
    </View>
  );
}

function nativeBorderStyle(style: string): ViewStyle['borderStyle'] {
  if (style === 'dashed' || style === 'dotted') return style;
  return 'solid';
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute' },
  clip: { position: 'absolute', overflow: 'hidden' },
});
