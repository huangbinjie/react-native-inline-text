import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/edit/constants';
import { type EditorTextRun } from 'react-native-block-editor/editor/edit/types';
import {
  createTextRunsFromText,
  getInputLayoutTextStyleAtSelection,
  getToolbarInlineColorAtSelection,
  getToolbarTextStyleAtSelection,
  reconcileTextChangeWithPlainText,
} from 'react-native-block-editor/editor/edit/utils';

describe('getToolbarTextStyleAtSelection', () => {
  it('uses the current typing style for collapsed selections', () => {
    const typingStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      italic: true,
      underline: true,
    };

    const runs = createTextRunsFromText('Hello world', typingStyle);

    expect(
      getToolbarTextStyleAtSelection(runs, { start: 11, end: 11 }, typingStyle),
    ).toMatchObject({
      bold: true,
      italic: true,
      underline: true,
    });
  });

  it('keeps mixed inline styles inactive across a selected range', () => {
    const boldStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      underline: true,
    };
    const regularStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      underline: true,
    };
    const runs: EditorTextRun[] = [
      ...createTextRunsFromText('Hello', boldStyle),
      ...createTextRunsFromText(' world', regularStyle),
    ];

    expect(
      getToolbarTextStyleAtSelection(
        runs,
        { start: 0, end: 11 },
        DEFAULT_EDITOR_TEXT_STYLE,
      ),
    ).toMatchObject({
      bold: false,
      underline: true,
    });
  });

  it('advances the controlled selection after typing', () => {
    const result = reconcileTextChangeWithPlainText({
      fallbackStyle: DEFAULT_EDITOR_TEXT_STYLE,
      nextText: 'Hello!',
      previousRuns: createTextRunsFromText('Hello', DEFAULT_EDITOR_TEXT_STYLE),
      previousSelection: { start: 5, end: 5 },
      previousText: 'Hello',
    });

    expect(result.nextSelection).toEqual({ start: 6, end: 6 });
    expect(result.nextTypingStyle.bold).toBe(false);
  });

  it('uses the active typing style for newly inserted text', () => {
    const boldTypingStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      italic: true,
    };

    const result = reconcileTextChangeWithPlainText({
      fallbackStyle: boldTypingStyle,
      nextText: 'Hi',
      previousRuns: [],
      previousSelection: { start: 0, end: 0 },
      previousText: '',
    });

    expect(result.runs).toMatchObject([
      {
        style: {
          bold: true,
          italic: true,
        },
        text: 'Hi',
      },
    ]);
    expect(result.nextTypingStyle).toMatchObject({
      bold: true,
      italic: true,
    });
  });

  it('uses the current typing style when inserting at the end of existing text', () => {
    const boldTypingStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
    };

    const result = reconcileTextChangeWithPlainText({
      fallbackStyle: boldTypingStyle,
      nextText: 'Hello!',
      previousRuns: createTextRunsFromText('Hello', DEFAULT_EDITOR_TEXT_STYLE),
      previousSelection: { start: 5, end: 5 },
      previousText: 'Hello',
    });

    expect(result.runs).toMatchObject([
      {
        style: {
          bold: false,
        },
        text: 'Hello',
      },
      {
        style: {
          bold: true,
        },
        text: '!',
      },
    ]);
    expect(result.nextTypingStyle.bold).toBe(true);
  });

  it('prefers an explicit native color for inserted text over a stale fallback selection', () => {
    const blackStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#000000',
    };
    const blueStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#0057ff',
    };

    const result = reconcileTextChangeWithPlainText({
      fallbackStyle: blackStyle,
      nextRuns: [
        ...createTextRunsFromText('AA', blackStyle),
        ...createTextRunsFromText('BBx', blueStyle),
      ],
      nextText: 'AABBx',
      previousRuns: [
        ...createTextRunsFromText('AA', blackStyle),
        ...createTextRunsFromText('BB', blueStyle),
      ],
      // Simulate a stale caret that would otherwise choose the black fallback.
      previousSelection: { start: 0, end: 0 },
      previousText: 'AABB',
    });

    expect(result.runs).toMatchObject([
      { style: { color: '#000000' }, text: 'AA' },
      { style: { color: '#0057ff' }, text: 'BBx' },
    ]);
  });

  it('uses the preceding run color at collapsed run boundaries', () => {
    const blackStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#000000',
    };
    const blueStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#0057ff',
    };
    const runs = [
      ...createTextRunsFromText('AA', blackStyle),
      ...createTextRunsFromText('BB', blueStyle),
    ];

    expect(
      getToolbarInlineColorAtSelection(runs, { start: 2, end: 2 }, blackStyle),
    ).toBe('#000000');
    expect(
      getToolbarInlineColorAtSelection(runs, { start: 4, end: 4 }, blackStyle),
    ).toBe('#0057ff');
  });

  it('keeps the preceding run color when inserting and removing a space at its end', () => {
    const blackStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#000000',
    };
    const blueStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      color: '#0057ff',
    };
    const runs = [
      ...createTextRunsFromText('AA', blackStyle),
      ...createTextRunsFromText('BB', blueStyle),
    ];

    const afterInsert = reconcileTextChangeWithPlainText({
      fallbackStyle: blackStyle,
      nextText: 'AABB ',
      previousRuns: runs,
      previousSelection: { start: 4, end: 4 },
      previousText: 'AABB',
    });

    expect(afterInsert.runs).toMatchObject([
      { style: { color: '#000000' }, text: 'AA' },
      { style: { color: '#0057ff' }, text: 'BB ' },
    ]);

    const afterDelete = reconcileTextChangeWithPlainText({
      fallbackStyle: blackStyle,
      nextText: 'AABB',
      previousRuns: afterInsert.runs,
      previousSelection: afterInsert.nextSelection,
      previousText: 'AABB ',
    });

    expect(afterDelete.runs).toMatchObject([
      { style: { color: '#000000' }, text: 'AA' },
      { style: { color: '#0057ff' }, text: 'BB' },
    ]);
    expect(afterDelete.nextTypingStyle.color).toBe('#0057ff');
  });

  it('uses the nearest style run before the caret for input layout', () => {
    const boldStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
    };
    const regularStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: false,
    };

    expect(
      getInputLayoutTextStyleAtSelection(
        [
          ...createTextRunsFromText('Ggg', boldStyle),
          ...createTextRunsFromText('a', regularStyle),
        ],
        { start: 4, end: 4 },
        regularStyle,
      ),
    ).toMatchObject({
      bold: false,
    });
  });

  it('prefers the recent trailing text style over a much older prefix', () => {
    const boldStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
    };
    const regularStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: false,
    };

    expect(
      getInputLayoutTextStyleAtSelection(
        [
          ...createTextRunsFromText('abcdefghijklmnop', regularStyle),
          ...createTextRunsFromText('WIDE', boldStyle),
        ],
        { start: 20, end: 20 },
        regularStyle,
      ),
    ).toMatchObject({
      bold: true,
    });
  });
});
