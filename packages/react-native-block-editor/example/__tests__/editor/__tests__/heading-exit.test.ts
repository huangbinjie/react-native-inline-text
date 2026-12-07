/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import { buildEditorBodyJson } from 'react-native-block-editor/editor/edit/utils';

import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';

import { createEditorBlocksFromBodyJson as deserializeBlocks } from '@rte-test/serialization/deserialization';

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';

const createEditorBlocksFromBodyJson = (
  ...args: Parameters<typeof deserializeBlocks>
) => deserializeBlocks(...args) as EditorTextBlock[];

function readFirstChild(bodyJson: string) {
  const parsed = JSON.parse(bodyJson);
  return parsed.root.children[0];
}

describe('h1 → Body exit keeps paragraph shape', () => {
  const initialJson = JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          type: 'extended-heading',
          tag: 'h1',
          style: 'text-align: right;',
          children: [
            {
              type: 'extended-text',
              format: 1,
              text: '又对齐',
              style: 'font-size: 30px; font-weight: 700',
            },
          ],
        },
      ],
    },
  });

  it('initially deserializes into block.heading="h1" with sourceNode', () => {
    const blocks = createEditorBlocksFromBodyJson(
      initialJson,
      null,
      createEditorWidgetRegistry(),
    );
    expect(blocks[0].widgetKey).toBe('text');
    if (blocks[0].widgetKey === 'text') {
      expect(blocks[0].data.heading).toBe('h1');
      expect(blocks[0].data.sourceNode?.tag).toBe('h1');
      expect(blocks[0].data.sourceNode?.type).toBe('extended-heading');
    }
  });

  it('exiting h1 (block.heading=null) serializes as paragraph (no tag and no h1 styling)', () => {
    const blocks = createEditorBlocksFromBodyJson(
      initialJson,
      null,
      createEditorWidgetRegistry(),
    );
    // 模拟 iOS toggleH1 → onChangeHtml 实际回调：
    //   - parsed.heading = null（HTML 顶部 <p> 包裹而非 <h1>）
    //   - parsed.runs 来自 native 已降级 inline style：font-size:14, font-weight:400
    // handleChangeBlockTextHtml 把 heading 写 null，但 sourceNode（来自 build 时的
    // 初值）仍可能是 {tag:'h1', type:'extended-heading'}.
    const exitedBlocks = blocks.map(b => {
      if (b.widgetKey !== 'text') return b;
      return {
        ...b,
        dirty: true,
        data: {
          ...b.data,
          heading: null,
          runs: b.data.runs.map(run => ({
            ...run,
            style: { ...run.style, fontSize: 14, bold: false },
          })),
        },
      };
    });

    const bodyJson = buildEditorBodyJson(
      exitedBlocks,
      createEditorWidgetRegistry(),
    );
    const paragraph = readFirstChild(bodyJson);

    expect(paragraph.tag).toBeUndefined();
    expect(paragraph.type).toBe('katana-paragraph');

    const firstText = paragraph.children[0];
    expect(firstText.style).not.toContain('font-size: 30px');
    expect(firstText.style).not.toContain('font-weight: 700');
  });

  it('REGRESSION: even if sourceNode still has h1/extended-heading, React heading=null forces paragraph', () => {
    // 复刻真实抓包：iOS toggleH1 退出 heading 时 native getHTML 返回的 bodyJson
    // 仍带 type: extended-heading + tag: h1（paragraphStyle 没切回，
    // 只有 inline font-weight 从 700 变成 400）。React onChangeHtml parser 在 HTML
    // 顶部看到 <h1>（因为 type 没改）会把 parsed.heading 写成 'h1' 而非 null——
    // 这是上游 iOS bug，无法在 React 侧根治。但若 parsed.heading 真的回到 null
    // （例如 native 这次正常输出 <p>），sourceNode 仍滞留 h1 的情况下，
    // resolveTextBlockNodeShape 不能让它再生成 h1。
    const blocks = createEditorBlocksFromBodyJson(
      initialJson,
      null,
      createEditorWidgetRegistry(),
    );
    expect(blocks[0].widgetKey).toBe('text');
    if (blocks[0].widgetKey !== 'text') return;

    const staleSourceNode = {
      ...(blocks[0].data.sourceNode ?? {}),
      tag: 'h1',
      type: 'extended-heading',
    };
    const blockWithStaleSource: (typeof blocks)[0] = {
      ...blocks[0],
      dirty: true,
      data: {
        ...blocks[0].data,
        heading: null,
        // critical: sourceNode 仍是 h1/extended-heading
        sourceNode: staleSourceNode,
        // runs 也反映 native 已降级 inline 但 font-size 仍可能残留 24
        runs: blocks[0].data.runs.map(run => ({
          ...run,
          style: { ...run.style, bold: false, fontSize: 14 },
        })),
      },
    };

    const bodyJson = buildEditorBodyJson(
      [blockWithStaleSource],
      createEditorWidgetRegistry(),
    );
    const paragraph = readFirstChild(bodyJson);

    expect(paragraph.tag).toBeUndefined();
    expect(paragraph.type).toBe('katana-paragraph');
  });

  it('exiting h1 then re-deserializing gives block.heading=null', () => {
    const blocks = createEditorBlocksFromBodyJson(
      initialJson,
      null,
      createEditorWidgetRegistry(),
    );
    const exitedBlocks = blocks.map(b => {
      if (b.widgetKey !== 'text') return b;
      return {
        ...b,
        dirty: true,
        data: {
          ...b.data,
          heading: null,
          runs: b.data.runs.map(run => ({
            ...run,
            style: { ...run.style, fontSize: 14, bold: false },
          })),
        },
      };
    });
    const bodyJson = buildEditorBodyJson(
      exitedBlocks,
      createEditorWidgetRegistry(),
    );
    const reloaded = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );

    expect(reloaded[0].widgetKey).toBe('text');
    if (reloaded[0].widgetKey === 'text') {
      expect(reloaded[0].data.heading).toBeNull();
    }
  });

  it('staying on h1 keeps its tag and explicitly stored font size', () => {
    const blocks = createEditorBlocksFromBodyJson(
      initialJson,
      null,
      createEditorWidgetRegistry(),
    );
    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());
    const paragraph = readFirstChild(bodyJson);

    expect(paragraph.tag).toBe('h1');
    expect(paragraph.type).toBe('extended-heading');

    const firstText = paragraph.children[0];
    expect(firstText.style).toContain('font-size: 30px');
    expect(firstText.style).toContain('font-weight: 700');
  });
});
