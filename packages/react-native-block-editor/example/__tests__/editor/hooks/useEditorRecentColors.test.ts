/**
 * useEditorRecentColors — 最近使用颜色 LRU / dedupe / 上限 持久化测试。
 */
import { type PropsWithChildren, createElement } from 'react';
import {
  RteRecentColorsProvider,
  type RteRecentColorsStore,
} from 'react-native-block-editor';
import { MAX_RECENT_TEXT_COLORS } from 'react-native-block-editor/editor/core/text/constants';

import { useEditorRecentColors } from '@rte-test/hooks/useEditorRecentColors';

import {
  act,
  renderHook as nativeRenderHook,
} from "@test-harness/rteRender";

let savedColors: string[] | undefined;
const store: RteRecentColorsStore = {
  load: () => savedColors,
  save: colors => { savedColors = [...colors]; },
};

function renderHook(hook: typeof useEditorRecentColors) {
  return nativeRenderHook(hook, {
    wrapper: ({ children }: PropsWithChildren) =>
      createElement(RteRecentColorsProvider, { value: store }, children),
  });
}

beforeEach(() => { savedColors = undefined; });

describe('useEditorRecentColors', () => {
  it('初始化为空数组', () => {
    const { result } = renderHook(() => useEditorRecentColors());

    expect(result.current.recentColors).toEqual([]);
  });

  it('pushRecentColor 把颜色推到最前', () => {
    const { result } = renderHook(() => useEditorRecentColors());

    act(() => {
      result.current.pushRecentColor('#FF0000');
    });
    act(() => {
      result.current.pushRecentColor('#00FF00');
    });

    expect(result.current.recentColors).toEqual(['#00FF00', '#FF0000']);
  });

  it('重复颜色会被去重并提到最前', () => {
    const { result } = renderHook(() => useEditorRecentColors());

    act(() => {
      result.current.pushRecentColor('#FF0000');
    });
    act(() => {
      result.current.pushRecentColor('#00FF00');
    });
    act(() => {
      result.current.pushRecentColor('#FF0000');
    });

    expect(result.current.recentColors).toEqual(['#FF0000', '#00FF00']);
  });

  it(`最多保留 ${MAX_RECENT_TEXT_COLORS} 条（超出会被裁剪）`, () => {
    const { result } = renderHook(() => useEditorRecentColors());

    act(() => {
      for (let i = 0; i < MAX_RECENT_TEXT_COLORS + 3; i += 1) {
        result.current.pushRecentColor(`#${i.toString(16).padStart(6, '0')}`);
      }
    });

    expect(result.current.recentColors).toHaveLength(MAX_RECENT_TEXT_COLORS);
    // 最新的（最后一次 push 的）排在最前。
    expect(result.current.recentColors[0]).toBe('#00000a');
  });

  it('空字符串被忽略（视为"无颜色"）', () => {
    const { result } = renderHook(() => useEditorRecentColors());

    act(() => {
      result.current.pushRecentColor('   ');
    });

    expect(result.current.recentColors).toEqual([]);
  });

  it('clearRecentColors 清空列表', () => {
    const { result } = renderHook(() => useEditorRecentColors());

    act(() => {
      result.current.pushRecentColor('#FF0000');
    });
    act(() => {
      result.current.clearRecentColors();
    });

    expect(result.current.recentColors).toEqual([]);
  });
});
