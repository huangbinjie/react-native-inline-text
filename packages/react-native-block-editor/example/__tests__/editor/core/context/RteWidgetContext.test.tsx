/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  RteHostProvider,
  useRteContentWidth,
} from 'react-native-block-editor/editor/core/context/RteHostContext';
import {
  RteWidgetProvider,
  useRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';

import { fireEvent, render } from '@test-harness/rteRender';

function WidgetProbe() {
  const { contentWidth, mode, node } = useRteWidget();

  return (
    <Text testID="widget-probe">
      {`${mode}:${contentWidth}:${node.type}:${mode === 'view'}`}
    </Text>
  );
}

it('inherits editor presentation through read-only widgets without supplying edit commands', () => {
  const registry = new WidgetRegistry();
  const widget = {
    node: { type: 'test' },
    depth: 0,
    isLast: true,
    nodeKey: 'test',
    path: ['test'],
  };
  function Probe() {
    const { mode, presentationMode, edit } = useRteWidget();
    return <Text>{`${mode}/${presentationMode}/${Boolean(edit)}`}</Text>;
  }
  const document = (mode: 'edit' | 'view') => (
    <RteHostProvider value={{ contentWidth: 320, widgetRegistry: registry }}>
      <RteWidgetProvider value={{ ...widget, mode }}>
        <RteWidgetProvider value={{ ...widget, mode: 'view' }}>
          <RteWidgetProvider value={{ ...widget, mode: 'view' }}>
            <Probe />
          </RteWidgetProvider>
        </RteWidgetProvider>
      </RteWidgetProvider>
    </RteHostProvider>
  );
  const result = render(document('edit'));
  expect(result.getByText('view/edit/false')).toBeTruthy();
  result.rerender(document('view'));
  expect(result.getByText('view/view/false')).toBeTruthy();
});

describe('RteWidgetContext', () => {
  it.each(['view', 'edit'] as const)(
    'combines host information with the %s widget',
    mode => {
      const { UNSAFE_getAllByType, getByTestId } = render(
        <RichTextContainer widgetRegistry={new WidgetRegistry()}>
          <RteWidgetProvider
            value={{
              mode,
              depth: 0,
              isLast: true,
              node: { type: 'promotional-banner' },
              nodeKey: 'root-0',
              path: ['root', 0],
            }}
          >
            <WidgetProbe />
          </RteWidgetProvider>
        </RichTextContainer>,
      );
      const contentContainer = UNSAFE_getAllByType(View)[1];

      fireEvent(contentContainer, 'layout', {
        nativeEvent: { layout: { height: 100, width: 360, x: 0, y: 0 } },
      });

      expect(getByTestId('widget-probe').props.children).toBe(
        `${mode}:360:promotional-banner:${mode === 'view'}`,
      );
    },
  );
});

it('shares the current view width through existing hooks and preserves child state across width changes', () => {
  const registry = new WidgetRegistry();
  const context = {
    contentWidth: 120,
    widgetRegistry: registry,
    onLinkPress: jest.fn(),
    onMediaPress: jest.fn(),
  };
  let observed: ReturnType<typeof useRteWidget> | undefined;
  function Probe() {
    const widget = useRteWidget();
    const width = useRteContentWidth();
    const [count, setCount] = useState(0);
    return (
      <Text
        testID="scoped-widget"
        onPress={() => {
          observed = widget;
          setCount(current => current + 1);
        }}
      >{`${widget.contentWidth}:${width}:${count}`}</Text>
    );
  }
  const view = (width: number) => (
    <RteHostProvider value={{ contentWidth: 500, widgetRegistry: registry }}>
      <RteWidgetProvider
        value={{
          mode: 'view',
          view: { ...context, contentWidth: width },
          node: { type: 'test' },
          nodeKey: 'test',
          depth: 0,
          isLast: true,
          path: ['test'],
        }}
      >
        <Probe />
      </RteWidgetProvider>
    </RteHostProvider>
  );
  const result = render(view(120));
  fireEvent.press(result.getByTestId('scoped-widget'));
  expect(observed?.node).toEqual({ type: 'test' });
  expect(observed?.view).not.toHaveProperty('node');
  expect(observed?.view).not.toHaveProperty('renderBlockNodes');
  expect(observed?.edit).toBeUndefined();
  result.rerender(view(160));
  expect(result.getByTestId('scoped-widget').props.children).toBe('160:160:1');
});
