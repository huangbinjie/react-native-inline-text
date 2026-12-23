/** huangbinjie <7148809+huangbinjie@users.noreply.github.com> · 2026-12-23 · Native preview discovery. */
import { RteDragSnapshotView } from '@rte-test/core/RteDragSnapshotView';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  UIManager: { getViewManagerConfig: (name: string) => name === 'RTEDragSnapshotView' },
  requireNativeComponent: (name: string) => name,
  StyleSheet: { absoluteFill: {} },
  View: 'View',
}));

it('uses the registered Android preview and passes the source tag', () => {
  const preview = RteDragSnapshotView({ sourceTag: 42 });
  expect(preview.type).toBe('RTEDragSnapshotView');
  expect(preview.props.sourceTag).toBe(42);
});
