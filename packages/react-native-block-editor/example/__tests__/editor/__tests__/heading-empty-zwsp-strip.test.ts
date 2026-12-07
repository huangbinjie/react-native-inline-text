/**
 * 回归测试：applyBlockHeading 在空段落切到 heading（如点 Title 抽屉）时，
 * setValue 推回 native 的 HTML 形如 `<html><h1>\u200B</h1></html>`
 * （ZWSP 占位让 iOS HeadingStyleBase.applyStyling 能 enumerate 到字符，
 *  把 heading 段落 style attach 到 typingAttributes，避免用户首字符以 body
 *  14px 渲染）。
 *
 * 该 ZWSP 对 React state 是冗余的、必须被反序列化剥掉，否则：
 *   - bodyJson 会持久化含 ZWSP 的 text/runs；
 *   - 后续 buildEnrichedHtmlFromTextBlock 会把 ZWSP 当真实字符 emit；
 *   - 只读视图会渲染不可见但占 width 的字符。
 *
 * 这里覆盖 parseEnrichedHtmlToTextBlock 必须把入站 ZWSP 完全 strip 掉。
 */
import type { EditorTextStyle } from 'react-native-block-editor/editor/core/text/types';

import { parseEnrichedHtmlToTextBlock } from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";

const FALLBACK_STYLE: EditorTextStyle = {
  align: 'left',
  bold: false,
  color: '#000000',
  fontFamily: 'system',
  fontSize: 14,
  italic: false,
  lineHeight: 20,
  size: 'md',
  strikethrough: false,
  underline: false,
};

describe('parseEnrichedHtmlToTextBlock strips ZWSP injected for empty-heading-paragraph attach', () => {
  it('strips leading ZWSP injected by applyBlockHeading (h1)', () => {
    // 真实场景：用户在空行点 Title 抽屉 → setValue('<html><h1>\u200B</h1></html>')
    // 后，native 在 onChangeHtml 回流时仍把 ZWSP 字符（已被 escape 或作为字面
    // 字符）写回 HTML。
    const html = '<html><h1>\u200B</h1></html>';
    const block = parseEnrichedHtmlToTextBlock(html, FALLBACK_STYLE);

    // heading 必须保留（不能因为 ZWSP 被剥就丢掉 heading 标签语义）
    expect(block.heading).toBe('h1');
    // text/runs 必须 empty，不残留 ZWSP
    expect(block.text).toBe('');
    expect(block.runs).toEqual([]);
  });

  it('strips ZWSP mixed with real text inside heading (native 自补 ZWSP + 用户首字符)', () => {
    // 用户首次键入 'A' 后 native 移除 ZWSP；但若 onChangeHtml 抢先在
    // removeSpacesIfNeededinHost 触发前回流，HTML 会同时含 ZWSP + 'A'。
    const html = '<html><h2>\u200BA</h2></html>';
    const block = parseEnrichedHtmlToTextBlock(html, FALLBACK_STYLE);

    expect(block.heading).toBe('h2');
    expect(block.text).toBe('A');
    expect(block.runs.map(run => run.text).join('')).toBe('A');
  });

  it('still strips ZWSP in regular paragraph (defensive)', () => {
    const html = '<html><p>\u200Bhello</p></html>';
    const block = parseEnrichedHtmlToTextBlock(html, FALLBACK_STYLE);

    expect(block.heading).toBeNull();
    expect(block.text).toBe('hello');
  });
});
