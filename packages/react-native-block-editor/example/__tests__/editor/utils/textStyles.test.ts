import { FORMAT_FLAGS } from 'react-native-block-editor/editor/constants';
import { parseCssFontFamily } from 'react-native-block-editor/editor/utils/fontFamily';
import {
  parseCssTextStyle,
  resolveFormatStyle,
} from 'react-native-block-editor/editor/utils/textStyles';

describe('parseCssFontFamily', () => {
  it('ignores unsupported family names so the platform default font is used', () => {
    expect(parseCssFontFamily('Natural')).toBeUndefined();
  });
});

describe('parseCssTextStyle', () => {
  it('keeps an explicit normal face so it can override inherited italic', () => {
    const inherited = { fontStyle: 'italic' as const };
    expect({
      ...inherited,
      ...parseCssTextStyle('font-family: Roboto; font-style: normal;'),
    }).toMatchObject({ fontStyle: 'normal' });
    expect(parseCssTextStyle('font-family: Inter;')).not.toHaveProperty(
      'fontStyle',
    );
  });
  it('retains named italic requests so the font layer can prepare the correct face', () => {
    expect(
      parseCssTextStyle(
        'font-family: Inter; font-style: italic; font-weight: 700;',
      ),
    ).toMatchObject({
      fontFamily: 'Inter',
      fontStyle: 'italic',
      fontWeight: '700',
    });
    expect(
      parseCssTextStyle('font-family: Georgia; font-style: oblique;'),
    ).toMatchObject({ fontFamily: 'Georgia', fontStyle: 'italic' });
  });
  it('keeps named CSS fonts as written for the host to resolve', () => {
    expect(parseCssTextStyle('font-family: Courier New;').fontFamily).toBe(
      'Courier New',
    );
    expect(parseCssTextStyle('font-family: arial;').fontFamily).toBe('arial');
  });

  it('treats unitless line-height as a multiple of font-size', () => {
    expect(
      parseCssTextStyle('font-size: 14px; line-height: 2.3;'),
    ).toMatchObject({
      fontSize: 14,
      lineHeight: 32.2,
    });
  });

  it('preserves explicit px units for letter-spacing and line-height', () => {
    expect(
      parseCssTextStyle('line-height: 2.3px; letter-spacing: 1.3px;'),
    ).toMatchObject({
      lineHeight: 2.3,
      letterSpacing: 1.3,
    });
  });
});

describe('resolveFormatStyle', () => {
  it('adds a stable lineHeight for superscript and subscript segments', () => {
    expect(resolveFormatStyle(FORMAT_FLAGS.superscript)).toMatchObject({
      fontSize: 10,
      lineHeight: 14,
    });

    expect(resolveFormatStyle(FORMAT_FLAGS.subscript)).toMatchObject({
      fontSize: 10,
      lineHeight: 14,
    });
  });
});
