/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { Portal } from 'react-native-paper';

import { BlockDragPreview } from '@rte-test/core/BlockDragPreview';

import { render, within } from '@test-harness/rteRender';

jest.mock('@rte-test/core/RteDragSnapshotView', () => ({
  RteDragSnapshotView: ({ sourceTag }: { sourceTag?: number | null }) => {
    const { View: NativeView } = require('react-native');
    return (
      <NativeView
        testID="rte-drag-snapshot"
        accessibilityLabel={String(sourceTag)}
      />
    );
  },
}));

it('mounts a native snapshot surface without rendering a React preview tree', async () => {
  const view = render(
    <Portal.Host>
      <BlockDragPreview onLayout={jest.fn()} sourceTag={123} style={{}} />
    </Portal.Host>,
  );

  const preview = within(await view.findByTestId('rte-block-drag-preview'));
  expect(preview.getByTestId('rte-drag-snapshot')).toBeTruthy();
  expect(
    preview.getByTestId('rte-drag-snapshot').props.accessibilityLabel,
  ).toBe('123');
});
