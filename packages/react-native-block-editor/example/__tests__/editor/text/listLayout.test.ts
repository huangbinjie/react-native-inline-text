/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Native list ordering uses injected presentation without built-in marker rules.
 */
import { buildEditorListLayoutMetadata } from '@package-test/components/molecules/editor-widgets/text/listLayout';
import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';
import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';

it('keeps list ordering without supplying default marker presentation', () => {
  const first = createTextBlock('first', undefined, { listType: 'number' });
  const second = createTextBlock('second', undefined, { listType: 'number' });
  const layout = buildEditorListLayoutMetadata([first, second]);
  expect([...layout.listIndexByBlockId.values()]).toEqual([1, 2]);
  expect(layout.listMarkerIndentByBlockId.size).toBe(0);
  expect(layout.listMarkerWidthByBlockId.size).toBe(0);
});

it('uses owner-provided geometry and shares each contiguous level maximum width', () => {
  const first = createTextBlock('first', undefined, { listType: 'number' });
  const second = createTextBlock('second', undefined, { listType: 'number' });
  const host = createTextBlock('', undefined, {
    listType: 'number',
    listHost: true,
  });
  const nested = createTextBlock('nested', undefined, {
    listType: 'number',
    listLevel: 1,
  });
  const last = createTextBlock('last', undefined, { listType: 'number' });
  const geometry = jest.fn((block: EditorTextBlock, index: number) => ({
    indent: block === nested ? 73 : 19,
    width: 100 + index,
  }));
  const layout = buildEditorListLayoutMetadata(
    [first, second, host, nested, last],
    geometry,
  );
  expect(
    geometry.mock.calls.map(([block, index]) => [block.id, index]),
  ).toEqual([
    [first.id, 1],
    [second.id, 2],
    [nested.id, 1],
    [last.id, 3],
  ]);
  expect(layout.listMarkerWidthByBlockId.get(first.id)).toBe(102);
  expect(layout.listMarkerWidthByBlockId.get(second.id)).toBe(102);
  expect(layout.listMarkerWidthByBlockId.get(nested.id)).toBe(101);
  expect(layout.listMarkerWidthByBlockId.get(last.id)).toBe(103);
  expect(layout.listMarkerIndentByBlockId.get(nested.id)).toBe(73);
  expect(layout.listMarkerIndentByBlockId.has(host.id)).toBe(false);
});
