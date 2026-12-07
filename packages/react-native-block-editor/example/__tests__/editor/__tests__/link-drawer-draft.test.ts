/**
 * Link drawer draft 自动填充测试。
 *
 * 覆盖场景：
 * 1. 选中文本后打开 link drawer，draft.text 应为选中文本
 * 2. 编辑已有链接时，draft 应包含 URL
 * 3. 无选区时打开 link drawer，draft 应为空
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type {
  EditorTextRun,
  EditorTextStyle,
} from 'react-native-block-editor/editor/edit/types';
import { createTextRunsFromText } from 'react-native-block-editor/editor/edit/utils';

const BASE_STYLE: EditorTextStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };

describe('Link drawer draft auto-fill logic', () => {
  /**
   * 模拟 RichTextEditor 中打开 link drawer 时的 draft 填充逻辑：
   * 1. 从 runs 拼出 plainText
   * 2. 用 selection 切出 selectedText
   * 3. 查找 selectedRuns 中是否有已存在的 link
   */
  function buildLinkDraft(
    runs: EditorTextRun[],
    selection: { start: number; end: number },
  ): { text: string; url: string } {
    const plainText = runs.map(r => r.text).join('');
    // 用 selection 原始位置截取文本（与修复后的 RichTextEditor 逻辑一致）
    const selStart = Math.min(selection.start, selection.end);
    const selEnd = Math.max(selection.start, selection.end);
    const selectedText = plainText.slice(selStart, selEnd);

    // 查找选区内是否有已有链接（用 selStart/selEnd 判断 run 重叠）
    let cursor = 0;
    let existingUrl = '';
    for (const run of runs) {
      const runEnd = cursor + run.text.length;
      if (cursor < selEnd && runEnd > selStart && run.link?.url) {
        existingUrl = run.link.url;
        break;
      }
      cursor = runEnd;
    }

    return { text: selectedText, url: existingUrl };
  }

  it('选中 "hello" → draft.text = "hello"', () => {
    const runs = [...createTextRunsFromText('hello world', BASE_STYLE)];
    const draft = buildLinkDraft(runs, { start: 0, end: 5 });
    expect(draft.text).toBe('hello');
    expect(draft.url).toBe('');
  });

  it('选中 "world" → draft.text = "world"', () => {
    const runs = [...createTextRunsFromText('hello world', BASE_STYLE)];
    const draft = buildLinkDraft(runs, { start: 6, end: 11 });
    expect(draft.text).toBe('world');
    expect(draft.url).toBe('');
  });

  it('选中带链接的文本 → draft 包含 URL', () => {
    const runs: EditorTextRun[] = [
      ...createTextRunsFromText('click ', BASE_STYLE),
      ...createTextRunsFromText('here', BASE_STYLE, {
        url: 'https://example.com',
        text: 'here',
      }),
    ];
    const draft = buildLinkDraft(runs, { start: 0, end: 10 });
    expect(draft.text).toBe('click here');
    expect(draft.url).toBe('https://example.com');
  });

  it('选中非链接文本 → draft.url 为空', () => {
    const runs: EditorTextRun[] = [
      ...createTextRunsFromText('plain text', BASE_STYLE),
    ];
    const draft = buildLinkDraft(runs, { start: 0, end: 10 });
    expect(draft.text).toBe('plain text');
    expect(draft.url).toBe('');
  });

  it('collapsed cursor (start === end) → draft.text 为空', () => {
    const runs = [...createTextRunsFromText('hello', BASE_STYLE)];
    const draft = buildLinkDraft(runs, { start: 3, end: 3 });
    expect(draft.text).toBe('');
    expect(draft.url).toBe('');
  });

  it('反向选区 (start > end) → 正常处理', () => {
    const runs = [...createTextRunsFromText('hello world', BASE_STYLE)];
    const draft = buildLinkDraft(runs, { start: 11, end: 0 });
    expect(draft.text).toBe('hello world');
    expect(draft.url).toBe('');
  });

  it('多 run 混合：部分有链接 → 取第一个链接 URL', () => {
    const runs: EditorTextRun[] = [
      ...createTextRunsFromText('aaa', BASE_STYLE, {
        url: 'a.com',
        text: 'aaa',
      }),
      ...createTextRunsFromText('bbb', BASE_STYLE),
      ...createTextRunsFromText('ccc', BASE_STYLE, {
        url: 'c.com',
        text: 'ccc',
      }),
    ];
    const draft = buildLinkDraft(runs, { start: 0, end: 9 });
    expect(draft.text).toBe('aaabbbccc');
    expect(draft.url).toBe('a.com');
  });
});
