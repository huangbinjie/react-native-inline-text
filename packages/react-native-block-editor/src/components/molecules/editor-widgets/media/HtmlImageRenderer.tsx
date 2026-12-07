/**
 * @author binmax
 * @date 2026-09-11
 * @description Normalize HTML image width limits before native size calculation.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import {
  type CustomBlockRenderer,
  IMGElement,
  useIMGElementProps,
} from 'react-native-render-html';

export const HtmlImageRenderer: CustomBlockRenderer = props => {
  const { style, ...restProps } = useIMGElementProps(props);
  const flatStyle = StyleSheet.flatten(style);
  const maxWidth = flatStyle?.maxWidth;
  // RNRH 6's useImageConcreteDimensions passes maxWidth directly to Math.min.
  // CSS percentages yield NaN there and bypass scaling to contentWidth.
  const percentage =
    typeof maxWidth === 'string' && maxWidth.endsWith('%')
      ? Number.parseFloat(maxWidth)
      : undefined;
  const resolvedStyle =
    percentage !== undefined &&
    Number.isFinite(percentage) &&
    restProps.contentWidth !== undefined
      ? {
          ...flatStyle,
          maxWidth: (restProps.contentWidth * percentage) / 100,
        }
      : style;

  return <IMGElement {...restProps} style={resolvedStyle} />;
};
