/**
 * @author zhengzhu-1m
 * @date 2026-11-17
 * @description useTextLink nativeRef 分支回归：runsData（block.data，供 runs
 * reconcile）与 selectionData（selectedTextBlock.data，供 selectedText/nextText）
 * 是两个独立快照，必须保持独立，不得错误合并为单一数据源。
 */
import type { EditorBlock, EditorTextBlockData } from 'react-native-block-editor/editor/edit/types';
import {
  DEFAULT_EDITOR_TEXT_STYLE,
  getPlainTextFromRuns,
} from 'react-native-block-editor/editor/edit/utils';

import { act, renderHook } from '@testing-library/react-native';

import type { EditorTextBlock, EditorTextStyle } from '@package-test/components/molecules/editor-widgets/text/types';
import type { TextFormatSession } from '@package-test/components/molecules/editor-widgets/text/useTextFormatSession';
import { useTextLink } from '@package-test/components/molecules/editor-widgets/text/useTextLink';

// 两份快照使用不同的文案与样式：一旦实现把 runsData/selectionData 合并成单一
// 来源，text 或 runs 至少一边会断言失败。
const registryStyle: EditorTextStyle = {
  ...DEFAULT_EDITOR_TEXT_STYLE,
  bold: true,
  color: '#ABCDEF',
};
const blockStyle: EditorTextStyle = {
  ...DEFAULT_EDITOR_TEXT_STYLE,
  bold: false,
  color: '#123456',
};

const selectionData: EditorTextBlockData = {
  // registry 快照：选区 {6,15} 恰好选中 "selected"
  text: 'Hello selected world',
  runs: [{ link: null, style: registryStyle, text: 'Hello selected world' }],
  style: registryStyle,
};

const blockData: EditorTextBlockData = {
  // blocks 里的 live copy：文案/结构与 registry 快照不同（嵌套输入异步更新的
  // 竞态场景），runs reconcile 必须基于这份而不是 registry 快照
  text: 'Stale block content',
  runs: [{ link: null, style: blockStyle, text: 'Stale block content' }],
  style: blockStyle,
};

const selectedTextBlock: EditorTextBlock = {
  id: 'block-1',
  widgetKey: 'text',
  dirty: false,
  data: selectionData,
};

const SELECTION = { end: 14, start: 6 };
const LINK_DRAFT = { text: 'LINK', url: 'https://example.com/pear' };

function buildSession(options?: { drawerSelection?: typeof SELECTION | null }) {
  let capturedUpdater:
    | ((blocks: EditorBlock[]) => EditorBlock[])
    | null = null;
  const drawerSelectionRef = {
    current: options?.drawerSelection === undefined ? SELECTION : null,
  };
  const keepEditingTextOnDrawerBlurRef = { current: true };
  const nativeRef = {
    current: { focus: jest.fn(), replaceDocument: jest.fn() },
  };
  const session = {
    drawerSelectionRef,
    focusedBlock: null,
    isControllerManagedInput: false,
    keepEditingTextOnDrawerBlurRef,
    nativeRef,
    persistRegionData: jest.fn(),
    requestSelectedTextFocus: jest.fn(),
    selectedTextBlock,
    selectedTextSelection: null,
    setHasChangesTrue: jest.fn(),
    setLinkDrawerVisible: jest.fn(),
    updateBlocks: jest.fn(
      (updater: (blocks: EditorBlock[]) => EditorBlock[]) => {
        capturedUpdater = updater;
      },
    ),
  };

  return {
    session: session as unknown as TextFormatSession,
    capturedUpdater: () => capturedUpdater,
    drawerSelectionRef,
    keepEditingTextOnDrawerBlurRef,
    nativeRef,
    setLinkDrawerVisible: session.setLinkDrawerVisible,
    updateBlocks: session.updateBlocks,
  };
}

it('keeps runsData and selectionData independent when committing a link on the native input', () => {
  const harness = buildSession();
  const { result } = renderHook(() => useTextLink(harness.session));

  act(() => {
    result.current.handleSubmitLink(LINK_DRAFT);
  });

  // native setLink 用 registry 快照推导出的选区（runs 无 link，不扩张范围）
  expect(harness.nativeRef.current.replaceDocument).toHaveBeenCalledWith(
    expect.objectContaining({ text: 'Hello LINK world' }),
    { start: 10, end: 10 },
  );
  expect(harness.keepEditingTextOnDrawerBlurRef.current).toBe(false);
  expect(harness.setLinkDrawerVisible).toHaveBeenCalledWith(false);
  expect(harness.drawerSelectionRef.current).toBeNull();

  // 把 updateBlocks 的 updater 应用到 live blocks：text 块带 stale data
  const imageBlock = {
    id: 'image-1',
    widgetKey: 'image',
    dirty: false,
    data: {},
  };
  const textBlock: EditorTextBlock = {
    id: 'block-1',
    widgetKey: 'text',
    dirty: false,
    data: blockData,
  };
  const nextBlocks = harness.capturedUpdater()!([imageBlock, textBlock]);

  // nextText 用的是 selectedTextBlock.data.text（"Hello selected world" 上
  // 把 {6,15} 替换为 "LINK"）；错误合并成 block.data 时会得到
  // "Stale LINKnt" 一类的结果。
  const nextTextBlock = nextBlocks.find(
    (block): block is EditorTextBlock => block.id === 'block-1',
  );
  expect(nextTextBlock?.data.text).toBe('Hello LINK world');
  expect(nextTextBlock?.dirty).toBe(true);
  // 无关 block 原样返回
  expect(nextBlocks.find(block => block.id === 'image-1')).toBe(imageBlock);

  // runs reconcile 用的是 block 自己的 style/runs/text：所有 run 保留
  // blockStyle（#123456 / 非加粗）；错误合并成 selectionData 时会得到
  // registryStyle（#ABCDEF / 加粗）。
  const runs = nextTextBlock?.data.runs ?? [];
  expect(runs.find(run => run.link)?.link?.key).toBe(
    harness.nativeRef.current.replaceDocument.mock.calls[0][0].runs.find(
      (run: { link?: unknown }) => run.link,
    ).link.key,
  );
  expect(getPlainTextFromRuns(runs)).toBe('Hello LINK world');
  expect(runs.length).toBeGreaterThan(0);
  for (const run of runs) {
    expect(run.style.color).toBe('#123456');
    expect(run.style.bold).toBe(false);
  }

  // 替换范围 {6,10} 内的 run 被打上 link
  let cursor = 0;
  const linkedRun = runs.find(run => {
    const runStart = cursor;
    cursor += run.text.length;
    return runStart <= 6 && cursor >= 10;
  });
  expect(linkedRun?.link?.text).toBe('LINK');
  expect(linkedRun?.link?.url).toBe('https://example.com/pear');
});

it('does nothing without a cached selection', () => {
  const harness = buildSession({ drawerSelection: null });
  const { result } = renderHook(() => useTextLink(harness.session));

  act(() => {
    result.current.handleSubmitLink(LINK_DRAFT);
  });

  expect(harness.nativeRef.current.replaceDocument).not.toHaveBeenCalled();
  expect(harness.updateBlocks).not.toHaveBeenCalled();
  expect(harness.setLinkDrawerVisible).not.toHaveBeenCalled();
});
