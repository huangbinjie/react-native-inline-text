import type {
  EditorBlock,
  EditorBlockLayout,
} from 'react-native-block-editor/editor/edit/types';

import { getNearestTextBlockIdInGap } from '@rte-test/edit/utils/block-hit-testing';

function textBlock(id: string): EditorBlock<unknown> {
  return {
    data: {},
    id,
    widgetKey: 'text',
  };
}

describe('getNearestTextBlockIdInGap', () => {
  const blocks = [textBlock('first'), textBlock('second')];
  const layouts: Record<string, EditorBlockLayout> = {
    first: { height: 22, y: 0 },
    second: { height: 22, y: 46 },
  };

  it('focuses the text block closest to a tap in the gap', () => {
    expect(getNearestTextBlockIdInGap(blocks, layouts, 28)).toBe('first');
    expect(getNearestTextBlockIdInGap(blocks, layouts, 40)).toBe('second');
  });

  it('does not claim taps inside a block or across a non-text block', () => {
    expect(getNearestTextBlockIdInGap(blocks, layouts, 10)).toBeNull();
    expect(getNearestTextBlockIdInGap(blocks, layouts, 50)).toBeNull();

    const mixedBlocks = [
      textBlock('first'),
      { data: {}, id: 'image', widgetKey: 'image' },
      textBlock('second'),
    ];
    const mixedLayouts = {
      ...layouts,
      image: { height: 80, y: 30 },
      second: { height: 22, y: 126 },
    };

    expect(
      getNearestTextBlockIdInGap(mixedBlocks, mixedLayouts, 110),
    ).toBeNull();
  });
});
