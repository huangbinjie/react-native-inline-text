/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React, { createContext, useContext, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { RtePortalHost } from 'react-native-block-editor';
import {
  RtePortal,
  useRtePresentDrawer,
} from 'react-native-block-editor/editor/RtePortal';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Portal as PaperPortal } from 'react-native-paper';
import { FullWindowOverlay } from 'react-native-screens';

import { fireEvent, render, within } from '@testing-library/react-native';

jest.mock('react-native-screens', () => {
  const React = require('react');
  const { View } = require('react-native');
  let nextLayer = 0;
  return {
    FullWindowOverlay: ({
      children,
      ...restProps
    }: React.PropsWithChildren) => {
      const [layer] = React.useState(() => ++nextLayer);
      return (
        <View testID="window-overlay" nativeID={String(layer)} {...restProps}>
          {children}
        </View>
      );
    },
  };
});

const CallerScope = createContext('global');

afterEach(() => jest.restoreAllMocks());

it('renders Android controls in the active Paper host without an iOS window overlay', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const onPress = jest.fn();
  const scene = (active: boolean) => (
    <RtePortalHost active={active}>
      <RtePortal>
        <Pressable onPress={onPress}>
          <Text>Format</Text>
        </Pressable>
      </RtePortal>
    </RtePortalHost>
  );
  const view = render(scene(true));
  fireEvent.press(await view.findByText('Format'));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId('window-overlay')).toBeNull();
  view.rerender(scene(false));
  expect(view.queryByText('Format')).toBeNull();
});

function Probe({ testID }: { testID: string }) {
  return <Text testID={testID}>{useContext(CallerScope)}</Text>;
}

it('inherits any scope outside the local host without manually copying values', async () => {
  const scene = (value: string) => (
    <PaperPortal.Host>
      <Probe testID="global" />
      <CallerScope.Provider value={value}>
        <RtePortalHost>
          <Probe testID="source" />
          <RtePortal>
            <Probe testID="preview" />
          </RtePortal>
        </RtePortalHost>
      </CallerScope.Provider>
    </PaperPortal.Host>
  );
  const view = render(scene('current'));
  expect((await view.findByTestId('preview')).props.children).toBe('current');
  const layer = view.getByTestId('window-overlay').props.nativeID;
  expect(view.getByTestId('global').props.children).toBe('global');
  view.rerender(scene('updated'));
  expect(view.getByTestId('preview').props.children).toBe('updated');
  expect(view.getByTestId('source').props.children).toBe('updated');
  expect(view.getByTestId('window-overlay').props.nativeID).toBe(layer);
});

it('removes inactive overlays while keeping the source component mounted', async () => {
  const mounted = jest.fn();
  function Source() {
    useEffect(() => {
      mounted();
    }, []);
    return <Text>Source stays mounted</Text>;
  }
  const scene = (active: boolean) => (
    <RtePortalHost active={active}>
      <Source />
      <RtePortal>
        <Text>Overlay</Text>
      </RtePortal>
    </RtePortalHost>
  );
  const view = render(scene(true));
  expect(await view.findByText('Overlay')).toBeTruthy();
  view.rerender(scene(false));
  expect(view.queryByText('Overlay')).toBeNull();
  expect(view.getByText('Source stays mounted')).toBeTruthy();
  view.rerender(scene(true));
  expect(await view.findByText('Overlay')).toBeTruthy();
  expect(mounted).toHaveBeenCalledTimes(1);
});

it('does not let an active nested host reactivate an inactive parent', () => {
  const view = render(
    <RtePortalHost active={false}>
      <RtePortalHost active>
        <Text>Nested source</Text>
        <RtePortal>
          <Text>Hidden overlay</Text>
        </RtePortal>
      </RtePortalHost>
    </RtePortalHost>,
  );
  expect(view.getByText('Nested source')).toBeTruthy();
  expect(view.queryByText('Hidden overlay')).toBeNull();
});

it('discards a presented drawer on blur and leaves the editor mounted', () => {
  const mounted = jest.fn();
  function Source() {
    const presentDrawer = useRtePresentDrawer();
    useEffect(() => {
      mounted();
    }, []);
    return (
      <Pressable
        accessibilityLabel="Open drawer"
        onPress={() =>
          presentDrawer?.(
            ({ visible }) => visible && <Text>Widget drawer</Text>,
          )
        }
      />
    );
  }
  const scene = (active: boolean) => (
    <RtePortalHost active={active}>
      <Source />
    </RtePortalHost>
  );
  const view = render(scene(true));
  fireEvent.press(view.getByLabelText('Open drawer'));
  expect(view.getByText('Widget drawer')).toBeTruthy();

  view.rerender(scene(false));
  expect(view.queryByText('Widget drawer')).toBeNull();
  view.rerender(scene(true));
  expect(view.queryByText('Widget drawer')).toBeNull();
  expect(mounted).toHaveBeenCalledTimes(1);
});

it('preserves window layering for multiple portals in one RTE host', async () => {
  const scene = (confirm: boolean) => (
    <RtePortalHost>
      <RtePortal>
        <Text>Editor toolbar</Text>
      </RtePortal>
      {confirm ? (
        <RtePortal>
          <View testID="confirmation-mask" style={StyleSheet.absoluteFill}>
            <Text>RTE confirmation</Text>
          </View>
        </RtePortal>
      ) : null}
    </RtePortalHost>
  );
  const view = render(scene(false));
  expect(await view.findByText('Editor toolbar')).toBeTruthy();
  view.rerender(scene(true));
  expect(await view.findByText('RTE confirmation')).toBeTruthy();
  const layers = view.getAllByTestId('window-overlay');
  expect(layers).toHaveLength(2);
  expect(within(layers[0]).getByText('Editor toolbar')).toBeTruthy();
  expect(within(layers[1]).getByText('RTE confirmation')).toBeTruthy();
  for (const overlay of view.UNSAFE_getAllByType(FullWindowOverlay)) {
    expect(overlay.props.unstable_accessibilityContainerViewIsModal).toBe(
      false,
    );
    const gestureRoot = overlay
      .findAllByType(GestureHandlerRootView)
      .find(node => node.props.pointerEvents === 'box-none');
    expect(gestureRoot).toBeDefined();
    expect(StyleSheet.flatten(gestureRoot!.props.style)).toEqual(
      StyleSheet.absoluteFill,
    );
  }
});
