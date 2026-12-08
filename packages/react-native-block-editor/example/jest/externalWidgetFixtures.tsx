/**
 * @author Bin Huang <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Minimal external definitions for editor extension contract tests.
 */
import React from 'react';
import { View } from 'react-native';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';

export const externalInlineFixture = createRteWidgetDefinition({
  key: 'fixture-inline', wireType: 'fixture-inline', kind: 'inline',
});
export const externalLinkFixture = createRteWidgetDefinition({
  key: 'fixture-link-block', wireType: 'fixture-link-block', kind: 'block',
  component: () => <View testID="link-media" />,
});
