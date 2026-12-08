/**
 * listMarkers 单测：bullet 三符号循环 / number 五格式循环、越界与循环回归。
 *
 * @author 黄斌杰
 * @date 2026-08-19
 * @description 嵌套列表 marker 派生规则（对齐 web）
 */
import {
  formatOrderedListMarker,
  getListMarkerDepth,
  getUnorderedListMarker,
} from '@package-test/components/molecules/editor-widgets/text/listMarkers';

describe('getListMarkerDepth（编辑态 listLevel / wire indent → depth）', () => {
  it.each([
    [0, undefined, 1],
    [2, undefined, 3],
    [undefined, 4, 5],
  ])('listLevel %s / indent %s → depth %s', (listLevel, indent, expected) => {
    expect(getListMarkerDepth(listLevel, indent)).toBe(expected);
  });
});

describe('getUnorderedListMarker（bullet：• → ◦ → ▪ 循环）', () => {
  it.each([
    [1, '•'],
    [2, '◦'],
    [3, '▪'],
    [4, '•'],
    [5, '◦'],
    [6, '▪'],
    [7, '•'],
  ])('depth %i → %s', (depth, expected) => {
    expect(getUnorderedListMarker(depth)).toBe(expected);
  });

  it('depth 越界（0 / 负数）按第 1 层处理', () => {
    expect(getUnorderedListMarker(0)).toBe('•');
    expect(getUnorderedListMarker(-3)).toBe('•');
  });
});

describe('formatOrderedListMarker（number：1. → A. → a. → I. → i. 循环）', () => {
  it.each([
    [1, 1, '1.'],
    [1, 12, '12.'],
    [2, 1, 'A.'],
    [2, 27, 'AA.'],
    [3, 1, 'a.'],
    [3, 28, 'ab.'],
    [4, 1, 'I.'],
    [4, 4, 'IV.'],
    [4, 9, 'IX.'],
    [4, 2026, 'MMXXVI.'],
    [5, 1, 'i.'],
    [5, 4, 'iv.'],
    [5, 9, 'ix.'],
    // 第 6 层循环回 decimal
    [6, 2, '2.'],
    [7, 3, 'C.'],
    [11, 1, '1.'],
  ])('depth %i value %i → %s', (depth, value, expected) => {
    expect(formatOrderedListMarker(depth, value)).toBe(expected);
  });

  it('depth 越界（0 / 负数）按第 1 层 decimal 处理', () => {
    expect(formatOrderedListMarker(0, 3)).toBe('3.');
    expect(formatOrderedListMarker(-1, 3)).toBe('3.');
  });

  it('罗马数字边界值正确', () => {
    expect(formatOrderedListMarker(4, 40)).toBe('XL.');
    expect(formatOrderedListMarker(4, 90)).toBe('XC.');
    expect(formatOrderedListMarker(4, 3999)).toBe('MMMCMXCIX.');
  });
});
