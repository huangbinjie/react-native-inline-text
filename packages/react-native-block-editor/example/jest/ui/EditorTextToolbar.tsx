/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Small host toolbar used by editor capability tests.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  useTextToolbarState,
  type EditorTextToolbarProps,
} from 'react-native-block-editor/controls';

export function EditorTextToolbar(props: EditorTextToolbarProps) {
  const state = useTextToolbarState(props);
  return (
    <View>
      {state.onEditTypography ? <Pressable accessibilityLabel="Format" onPress={state.onEditTypography}><Text>Format</Text></Pressable> : null}
      {state.canRenderFormatting ? (
        <Pressable
          accessibilityLabel="Bold"
          onPress={() =>
            state.isCollapsed
              ? state.blockStyleActions?.toggleBlockBold()
              : state.handle?.toggleBold?.()
          }
        >
          <Text>Bold</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
