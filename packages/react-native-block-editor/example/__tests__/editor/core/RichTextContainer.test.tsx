/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useRteContentWidth } from 'react-native-block-editor/editor/core/context/RteHostContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';

import { fireEvent, render } from '@test-harness/rteRender';

function RuntimeProbe() {
  const contentWidth = useRteContentWidth();

  return <Text testID="runtime-probe">{contentWidth}</Text>;
}

describe('RichTextContainer', () => {
  it('starts at the shell width and still follows subsequent native layout', () => {
    const { UNSAFE_getAllByType, getByTestId } = render(
      <RichTextContainer
        initialContentWidth={320}
        widgetRegistry={new WidgetRegistry()}
      >
        <RuntimeProbe />
      </RichTextContainer>,
    );
    expect(getByTestId('runtime-probe').props.children).toBe(320);

    fireEvent(UNSAFE_getAllByType(View)[1], 'layout', {
      nativeEvent: { layout: { height: 100, width: 280, x: 0, y: 0 } },
    });
    expect(getByTestId('runtime-probe').props.children).toBe(280);
  });

  it('provides the measured content width', () => {
    const { UNSAFE_getAllByType, getByTestId } = render(
      <RichTextContainer widgetRegistry={new WidgetRegistry()}>
        <RuntimeProbe />
      </RichTextContainer>,
    );
    const contentContainer = UNSAFE_getAllByType(View)[1];

    fireEvent(contentContainer, 'layout', {
      nativeEvent: { layout: { height: 100, width: 320, x: 0, y: 0 } },
    });

    expect(getByTestId('runtime-probe').props.children).toBe(320);
  });

  it('updates consumers from the measured inner container width', () => {
    const { UNSAFE_getAllByType, getByTestId } = render(
      <RichTextContainer widgetRegistry={new WidgetRegistry()}>
        <RuntimeProbe />
      </RichTextContainer>,
    );
    const contentContainer = UNSAFE_getAllByType(View)[1];

    fireEvent(contentContainer, 'layout', {
      nativeEvent: { layout: { height: 100, width: 280, x: 0, y: 0 } },
    });

    expect(getByTestId('runtime-probe').props.children).toBe(280);
  });
});
