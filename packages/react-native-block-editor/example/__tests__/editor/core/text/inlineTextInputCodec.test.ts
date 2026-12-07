/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildEnrichedHtmlFromTextBlock } from 'react-native-block-editor/editor/serialization/html-runs';

import {
  applyInputEdit,
  projectInputContent,
} from '@rte-test/core/text/inlineTextInputCodec';

import {
  readInputDocument,
  writeInputHtml,
} from '@test-harness/inlineTextFixtures';

it('does not attach a wrapper to replacement text without a native identity', () => {
  const sourceNode = { id: 'bookmark-1', type: 'bookmark' };
  const runs = [
    {
      text: 'old',
      style: DEFAULT_EDITOR_TEXT_STYLE,
      inlineContainers: [{ key: 'wrapper', sourceNode }],
    },
  ];
  const document = readInputDocument(
    '<p><span data-rte-inline-path="wrapper">old</span></p>',
    runs,
  );
  const replaced = applyInputEdit(
    document,
    {
      kind: 'replace',
      range: { start: 0, end: 3 },
      inserted: { text: 'new', styles: [] },
    },
    runs,
  );
  expect(projectInputContent(replaced)).toMatchObject({ text: 'new' });
  expect(projectInputContent(replaced).annotations).toEqual([]);
});

it('projects UTF-16 ranges and round-trips text, markup and opaque inline identities', () => {
  const sourceNode = { id: 'stored-link', type: 'link', target: '_blank' };
  const previousRuns = [
    {
      text: '😀',
      style: DEFAULT_EDITOR_TEXT_STYLE,
      link: {
        key: 'same-url-first',
        text: '😀',
        url: 'https://test.com',
        sourceNode,
      },
      inlineContainers: [{ key: 'wrapped', sourceNode }],
    },
  ];
  const html =
    '<html><h3 style="text-align: right; line-height: 28px">' +
    '<span data-rte-inline-path="wrapped"><a href="https://test.com" data-rte-link-id="same-url-first"><b>😀</b></a></span>' +
    '<span data-variable="name">[Name]</span>\u200B ' +
    '<span style="color: #9b3c10"><a href="https://test.com" data-rte-link-id="same-url-second">B</a></span>&lt;<br/></h3></html>';
  const document = readInputDocument(html, previousRuns);
  const content = projectInputContent(document);
  expect(content.text).toBe('😀[Name] B<\n');
  const annotations = content.annotations?.filter(
    annotation => annotation.kind !== 'identity',
  );
  expect(annotations).toEqual([
    expect.objectContaining({ kind: 'link', range: { start: 0, end: 2 } }),
    expect.objectContaining({ kind: 'atomic', range: { start: 2, end: 8 } }),
    expect.objectContaining({ kind: 'link', range: { start: 9, end: 10 } }),
  ]);
  expect(annotations?.[0].id).not.toBe(annotations?.[2].id);
  expect(content.styles).toContainEqual(
    expect.objectContaining({
      range: { start: 0, end: 2 },
      style: expect.objectContaining({ bold: true, color: '#2081ff' }),
    }),
  );
  expect(content.styles).toContainEqual(
    expect.objectContaining({
      range: { start: 9, end: 10 },
      style: expect.objectContaining({ color: '#9b3c10' }),
    }),
  );
  const edited = applyInputEdit(
    document,
    {
      kind: 'replace',
      range: { start: 10, end: 11 },
      inserted: { text: '字', styles: [] },
    },
    previousRuns,
  );
  expect(edited.runs[0].link?.sourceNode).toBe(sourceNode);
  expect(edited.runs[0].inlineContainers?.[0].sourceNode).toBe(sourceNode);
  expect(writeInputHtml(edited)).toContain(
    '<h3 style="text-align: right; line-height: 28px">',
  );
  expect(writeInputHtml(edited)).toContain('data-rte-inline-path="wrapped"');
  expect(writeInputHtml(edited)).toContain('data-rte-link-id="same-url-first"');
  expect(writeInputHtml(edited)).toContain('data-variable="name"');
  expect(writeInputHtml(edited)).toContain('字<br/>');
});

it('deletes the second identical range by native coordinates and restores its protected metadata on undo', () => {
  const firstNode = { id: 'first', type: 'variable' };
  const secondNode = { id: 'second', type: 'variable' };
  const previousRuns = [firstNode, secondNode].map(sourceNode => ({
    text: 'X',
    style: DEFAULT_EDITOR_TEXT_STYLE,
    protectedToken: 'label',
    inlineContainers: [{ key: sourceNode.id, sourceNode }],
  }));
  const document = readInputDocument(
    buildEnrichedHtmlFromTextBlock({
      runs: previousRuns,
      style: DEFAULT_EDITOR_TEXT_STYLE,
      text: 'XX',
    }),
    previousRuns,
  );
  const annotations = projectInputContent(document).annotations!;
  const [firstAtomic, secondAtomic] = annotations.filter(
    annotation => annotation.kind === 'atomic',
  );
  expect(firstAtomic.id).not.toBe(secondAtomic.id);

  const deleted = applyInputEdit(
    document,
    {
      kind: 'replace',
      range: { start: 1, end: 2 },
      inserted: { text: '', styles: [] },
    },
    previousRuns,
  );
  expect(deleted.runs[0].inlineContainers?.[0].sourceNode).toBe(firstNode);

  const restored = applyInputEdit(
    deleted,
    {
      kind: 'replace',
      range: { start: 1, end: 1 },
      inserted: {
        text: 'X',
        styles: [],
        annotations: annotations
          .filter(annotation => annotation.range.start === 1)
          .map(annotation => ({ ...annotation, range: { start: 0, end: 1 } })),
      },
    },
    previousRuns,
  );
  expect(restored.runs[1].inlineContainers?.[0].sourceNode).toBe(secondNode);
});

it('applies a style patch only within its native range, including across a line ending', () => {
  const document = readInputDocument('<html><p><b>aa</b><br/>aa</p></html>');
  const edited = applyInputEdit(
    document,
    {
      kind: 'style',
      range: { start: 1, end: 4 },
      patch: { bold: false, italic: true },
    },
    [],
  );
  expect(
    edited.runs.map(({ text, style }) => [text, style.bold, style.italic]),
  ).toEqual([
    ['a', true, false],
    ['a\na', false, true],
    ['a', false, false],
  ]);
  expect(writeInputHtml(edited)).toBe(
    '<html><p><b>a</b><i>a<br/>a</i>a</p></html>',
  );
});

it('keeps newly saved inline metadata when subsequent typing changes neighboring text', () => {
  const sourceRun = {
    text: 'target',
    style: DEFAULT_EDITOR_TEXT_STYLE,
    inlineContainers: [
      { key: 'bookmark', sourceNode: { type: 'bookmark', hash: 'previous' } },
    ],
  };
  const document = readInputDocument(
    '<html><p>A<span data-rte-inline-path="bookmark">target</span></p></html>',
    [sourceRun],
  );
  const latestSource = { type: 'bookmark', hash: 'updated' };
  const edited = applyInputEdit(
    document,
    {
      kind: 'replace',
      range: { start: 0, end: 1 },
      inserted: { text: 'Z', styles: [] },
    },
    [
      {
        ...sourceRun,
        inlineContainers: [{ key: 'bookmark', sourceNode: latestSource }],
      },
    ],
  );
  expect(edited.runs[1].inlineContainers?.[0].sourceNode).toBe(latestSource);
});

it('restores an unlinked inline wrapper after its whole native range was deleted', () => {
  const wrapper = {
    type: 'bookmark',
    id: 'independent-anchor',
    future: { keep: true },
  };
  const previousRuns = [
    {
      text: 'same',
      style: DEFAULT_EDITOR_TEXT_STYLE,
      inlineContainers: [{ key: 'wrapper-key', sourceNode: wrapper }],
    },
  ];
  const document = readInputDocument(
    '<html><p><span data-rte-inline-path="wrapper-key">same</span>same</p></html>',
    previousRuns,
  );
  const [identity] = projectInputContent(document).annotations ?? [];
  expect(identity).toEqual({
    id: '["wrapper-key"]',
    kind: 'identity',
    range: { start: 0, end: 4 },
  });

  const deleted = applyInputEdit(
    document,
    {
      kind: 'replace',
      range: { start: 0, end: 4 },
      inserted: { text: '', styles: [] },
    },
    previousRuns,
  );
  expect(deleted.text).toBe('same');
  expect(deleted.runs[0].inlineContainers).toBeUndefined();

  const restored = applyInputEdit(
    deleted,
    {
      kind: 'replace',
      range: { start: 0, end: 0 },
      inserted: { text: 'same', styles: [], annotations: [identity] },
    },
    previousRuns,
  );
  expect(restored.runs[0].inlineContainers?.[0].sourceNode).toBe(wrapper);
  expect(restored.runs[1].inlineContainers).toBeUndefined();
});
