/**
 * @author 黄斌杰
 * @date 2026-11-13
 * @description Format and Fonts navigation and window-level menu placement.
 */
import { Keyboard, View } from 'react-native';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { Portal } from 'react-native-paper';

import { fireEvent, render, within } from '@testing-library/react-native';

import { DropdownMenu } from '@package-test/components/molecules/dropdown-menu/DropdownMenu';

import { EditorTypographyDrawer } from '@package-test/components/molecules/editor-widgets/text/EditorTypographyDrawer';

jest.mock('react-native-screens', () => {
  const { View: Overlay } = require('react-native');
  return {
    FullWindowOverlay: ({ children }: React.PropsWithChildren) => (
      <Overlay testID="format-window">{children}</Overlay>
    ),
  };
});

const noop = () => {};
const callbacks = {
  onClose: noop,
  onIndent: noop,
  onOutdent: noop,
  onSelectAlign: noop,
  onSelectPreset: noop,
  onToggleBold: noop,
  onToggleBulletList: noop,
  onToggleItalic: noop,
  onToggleNumberList: noop,
  onToggleQuote: noop,
  onToggleStrikethrough: noop,
  onToggleUnderline: noop,
};

function renderDrawer(
  overrides: Partial<React.ComponentProps<typeof EditorTypographyDrawer>> = {},
) {
  return render(
    <Portal.Host>
      <EditorTypographyDrawer
        {...callbacks}
        enrichedStyleState={null}
        fontFamily="system"
        selectedStyle={DEFAULT_EDITOR_TEXT_STYLE}
        uniformBlockStyle={DEFAULT_EDITOR_TEXT_STYLE}
        onSelectFontFamily={noop}
        onSelectFontSize={noop}
        visible
        {...overrides}
      />
    </Portal.Host>,
  );
}

afterEach(() => jest.restoreAllMocks());

it('returns to Format without closing the editing session', async () => {
  const onSelectFontFamily = jest.fn();
  const onClose = jest.fn();
  const view = renderDrawer({ onSelectFontFamily, onClose });
  const fontButton = await view.findByLabelText('Font family');

  fireEvent.press(fontButton);
  expect(
    view.getByRole('button', { name: 'Default', selected: true }),
  ).toBeTruthy();
  fireEvent.press(view.getByLabelText('Back to Format'));
  expect(view.getByLabelText('Font family')).toBeTruthy();
  expect(onSelectFontFamily).not.toHaveBeenCalled();

  fireEvent.press(view.getByLabelText('Font family'));
  fireEvent.press(view.getByRole('button', { name: 'Montserrat' }));
  expect(view.getByLabelText('Font family')).toBeTruthy();
  expect(onSelectFontFamily).toHaveBeenCalledTimes(1);
  expect(onSelectFontFamily).toHaveBeenCalledWith('Montserrat');
  expect(onClose).not.toHaveBeenCalled();
});

it.each([12, 13, 14])(
  'indicates the effective paragraph size %s',
  async fontSize => {
    const view = renderDrawer({
      activeHeading: null,
      selectedStyle: { ...DEFAULT_EDITOR_TEXT_STYLE, fontSize },
    });
    const body = await view.findByRole('button', { name: 'Body' });
    expect(body.props.accessibilityState.selected).toBe(fontSize === 14);
    const more = view.getByLabelText('More font sizes');
    expect(more.props.accessibilityState.selected).toBe(fontSize !== 14);
    const menu = view
      .UNSAFE_getAllByType(DropdownMenu)
      .find(candidate =>
        candidate.props.items?.some(
          (item: { id?: string } | null) => item?.id === 'editor-font-size-12',
        ),
      );
    const items = menu!.props.items;
    expect(
      items.filter((item: { selected?: boolean }) => item.selected),
    ).toEqual(
      fontSize === 14
        ? []
        : [expect.objectContaining({ title: String(fontSize) })],
    );
  },
);

it.each([
  ['h1', 'Title'],
  ['h2', 'Subtitle'],
  ['h3', 'Heading'],
] as const)('highlights %s as %s in Format', async (activeHeading, label) => {
  const view = renderDrawer({ activeHeading });
  expect(
    await view.findByRole('button', { name: label, selected: true }),
  ).toBeTruthy();
});

it('mounts the size menu above Format in the same window overlay', async () => {
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  type MeasureCallback = (x: number, y: number, width: number, height: number) => void;
  const viewPrototype = View.prototype as unknown as {
    measureInWindow(callback: MeasureCallback): void;
  };
  jest.spyOn(viewPrototype, 'measureInWindow').mockImplementation(function (
    this: { props: { testID?: string } },
    callback: MeasureCallback,
  ) {
    if (this.props.testID === 'dropdown-menu-coordinate-space') {
      callback(0, 0, 390, 844);
    } else {
      callback(280, 600, 56, 50);
    }
  });
  const onSelectFontSize = jest.fn();
  const view = renderDrawer({ onSelectFontSize });
  fireEvent.press(await view.findByLabelText('More font sizes'));
  const overlay = within(view.getByTestId('format-window'));
  const panel = await overlay.findByTestId('dropdown-menu-panel');
  fireEvent(overlay.getByTestId('dropdown-menu-coordinate-space'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
  });
  expect(panel.props.pointerEvents).toBe('auto');
  fireEvent.press(within(panel).getByText('32'));
  expect(onSelectFontSize).toHaveBeenCalledWith(32);
});
