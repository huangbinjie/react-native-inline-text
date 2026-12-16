/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-16
 * @description List marker rendering around the native text input.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { render } from '@testing-library/react-native';

import { TextBlockFrame } from '@package-test/components/molecules/editor-widgets/text/TextBlockFrame';
import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';

it('keeps empty marker text out of heading layout while retaining real list markers', () => {
  const frame = (block: ReturnType<typeof createTextBlock>) => (
    <TextBlockFrame block={block} sizeStyle={block.data.style} listIndex={2}>
      <View testID="input" />
    </TextBlockFrame>
  );
  const view = render(
    frame(createTextBlock('Title', undefined, { heading: 'h2' })),
  );
  expect(view.getByTestId('input')).toBeTruthy();
  expect(view.UNSAFE_queryByType(Text)).toBeNull();

  view.rerender(
    frame(createTextBlock('Second', undefined, { listType: 'number' })),
  );
  expect(view.getByText('2.')).toBeTruthy();
  view.rerender(
    frame(createTextBlock('Item', undefined, { listType: 'bullet' })),
  );
  expect(view.getByText('•')).toBeTruthy();
});
