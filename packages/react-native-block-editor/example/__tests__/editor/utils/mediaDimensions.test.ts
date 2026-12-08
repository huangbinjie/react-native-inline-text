/**
 * Regression tests for Generic media dimension calculations.
 * @author Bin Huang
 * @date 2026-10-08
 */
import { resolveMediaDisplayDimensions } from 'react-native-block-editor/editor/utils/mediaDimensions';

const baseDimensions = { baseWidth: 800, baseHeight: 600 };

describe('Web media percentage dimensions', () => {
  it('scales width and height independently against the container, as Web does', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '100%' },
        400,
      ),
    ).toEqual({ width: 200, height: 300 });
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '50%' },
        400,
      ),
    ).toEqual({ width: 200, height: 150 });
  });

  it('responds to container changes without minimum sizes stretching small media', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: '50%' },
        100,
      ),
    ).toEqual({ width: 50, height: 37.5 });
  });

  it('respects pixel dimensions and uses natural aspect ratio for auto height', () => {
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '200px', height: '75px' },
        400,
      ),
    ).toEqual({ width: 200, height: 75 });
    expect(
      resolveMediaDisplayDimensions(
        { ...baseDimensions, width: '50%', height: 'auto' },
        400,
      ),
    ).toEqual({ width: 200, height: 150 });
  });
});
