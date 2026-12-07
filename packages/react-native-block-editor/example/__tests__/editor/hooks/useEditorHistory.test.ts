/**
 * useEditorHistory — undo/redo 历史栈核心行为测试。
 *
 * 重点覆盖：commit/undo/redo 状态对、text coalesce 合并、subscribe 通知时机。
 */
import type { EditorBlock as CoreEditorBlock } from 'react-native-block-editor/editor/edit/types';

import { useEditorHistory } from '@rte-test/hooks/useEditorHistory';

import { act, renderHook } from '@test-harness/rteRender';

// Fixtures intentionally exercise heterogeneous widget payloads.
type EditorBlock = CoreEditorBlock<any>;

const mkTextBlock = (id: string, text: string): EditorBlock => ({
  id,
  widgetKey: 'text',
  data: {
    text,
    runs: [
      {
        text,
        style: {
          align: 'left',
          bold: false,
          fontFamily: 'system',
          italic: false,
          size: 'md',
          strikethrough: false,
          underline: false,
        },
      },
    ],
    style: {
      align: 'left',
      bold: false,
      fontFamily: 'system',
      italic: false,
      size: 'md',
      strikethrough: false,
      underline: false,
    },
    sourceNode: { type: 'text', text },
  },
});

const mkBlocks = (pairs: [string, string][]): EditorBlock[] =>
  pairs.map(([id, text]) => mkTextBlock(id, text));

describe('useEditorHistory', () => {
  it('tracks non-text block content changes as undoable', () => {
    const initial: EditorBlock = {
      id: 'image-1',
      widgetKey: 'image',
      data: {
        baseHeight: 100,
        baseWidth: 100,
        caption: 'before',
        position: 'center',
        url: 'file:///before.jpg',
      },
    };
    const next: EditorBlock = {
      ...initial,
      data: {
        ...initial.data,
        caption: 'after',
        url: 'https://cdn.example.com/after.jpg',
      },
    };
    const { result } = renderHook(() => useEditorHistory([initial]));

    act(() => {
      result.current.commit([initial], [next]);
    });

    expect(result.current.canUndo).toBe(true);
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo([next]);
    });
    expect(restored).toEqual([initial]);
  });

  it('deeply clones widget data in undo snapshots', () => {
    const initial: EditorBlock = {
      data: {
        nested: {
          enabled: true,
        },
      },
      id: 'widget-1',
      widgetKey: 'settings',
    };
    const next: EditorBlock = {
      ...initial,
      data: {
        nested: {
          enabled: false,
        },
      },
    };
    const { result } = renderHook(() => useEditorHistory([initial]));

    act(() => {
      result.current.commit([initial], [next]);
    });
    initial.data = {
      nested: {
        enabled: 'mutated-after-commit',
      },
    };

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo([next]);
    });
    expect((restored as EditorBlock[] | null)?.[0]?.data).toEqual({
      nested: {
        enabled: true,
      },
    });
  });

  it('初始状态：canUndo/canRedo 均 false', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('无 history 变化时保持 API 身份稳定', () => {
    const { result, rerender } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );
    const initialApi = result.current;

    rerender(undefined);

    expect(result.current).toBe(initialApi);
  });

  it('history 栈变化时保持 commit 方法身份稳定', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );
    const initialCommit = result.current.commit;

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'changed']]),
      );
    });

    expect(result.current.commit).toBe(initialCommit);
  });

  it('commit 后 canUndo=true / canRedo=false', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'init2']]),
      );
    });

    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
  });

  it('undo 后回到 prevBlocks，canRedo 变 true', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'v1']]));
    });

    expect(restored).toEqual(mkBlocks([['b1', 'init']]));
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
  });

  it('redo 把 undo 撤销的状态追回', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });
    act(() => {
      result.current.undo(mkBlocks([['b1', 'v1']]));
    });

    let redoRestored: EditorBlock[] | null = null;
    act(() => {
      redoRestored = result.current.redo(mkBlocks([['b1', 'init']]));
    });

    expect(redoRestored).toEqual(mkBlocks([['b1', 'v1']]));
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
  });

  it('新 commit 会清空 future（undo 再编辑后无法 redo）', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });
    act(() => {
      result.current.undo(mkBlocks([['b1', 'v1']]));
    });
    expect(result.current.canRedo).toBe(true);

    // 用户 undo 后又输入新内容 —— future 必须清空。
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v2']]),
      );
    });
    expect(result.current.canRedo).toBe(false);
  });

  it('text coalesce：500ms 内连续 text commit 合并为一条 past', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', '']])),
    );

    act(() => {
      result.current.commit(mkBlocks([['b1', '']]), mkBlocks([['b1', 'a']]), {
        coalesce: 'text',
      });
    });
    expect(result.current.canUndo).toBe(true);

    // 第二次 text 输入 —— 应当合并到栈顶而非新增一条。
    act(() => {
      result.current.commit(mkBlocks([['b1', 'a']]), mkBlocks([['b1', 'ab']]), {
        coalesce: 'text',
      });
    });
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'ab']]),
        mkBlocks([['b1', 'abc']]),
        { coalesce: 'text' },
      );
    });

    // undo 一次应当回到「打字开始之前」（即空文本）。
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'abc']]));
    });

    expect(restored).toEqual(mkBlocks([['b1', '']]));
    expect(result.current.canUndo).toBe(false);
  });

  it('结构性变更（coalesce=none）每次都新增 past 条目', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', '']])),
    );

    act(() => {
      result.current.commit(mkBlocks([['b1', '']]), mkBlocks([['b1', 'a']]));
    });
    act(() => {
      result.current.commit(mkBlocks([['b1', 'a']]), mkBlocks([['b1', 'b']]));
    });

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'b']]));
    });
    // 第一次 undo 只回到上一次结构变更，不跳到原始。
    expect(restored).toEqual(mkBlocks([['b1', 'a']]));
    expect(result.current.canUndo).toBe(true);
  });

  it('reset 清空 past/future', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });
    expect(result.current.canUndo).toBe(true);

    act(() => {
      result.current.reset(mkBlocks([['b1', 'fresh']]));
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('subscribe：commit 后 listener 被通知', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    const listener = jest.fn();
    act(() => {
      result.current.subscribe(listener);
    });

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });
    // React commit 后通过 useEffect 派发，act flush 后应被调用。
    expect(listener).toHaveBeenCalled();
  });

  it('subscribe：unsubscribe 后不再被通知', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    const listener = jest.fn();
    let unsubscribe: () => void = () => {};
    act(() => {
      unsubscribe = result.current.subscribe(listener);
    });
    act(() => {
      unsubscribe();
    });

    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'v1']]),
      );
    });
    expect(listener).not.toHaveBeenCalled();
  });

  // ----- 用户场景覆盖（针对线上反馈：特定类型变更是否 undoable） -----

  it('多块顺序变更：undo 链逐步回到原始顺序', () => {
    const { result } = renderHook(() =>
      useEditorHistory(
        mkBlocks([
          ['b1', 'A'],
          ['b2', 'B'],
        ]),
      ),
    );

    // 用户 1: 把 b2 移到 b1 前面
    act(() => {
      result.current.commit(
        mkBlocks([
          ['b1', 'A'],
          ['b2', 'B'],
        ]),
        mkBlocks([
          ['b2', 'B'],
          ['b1', 'A'],
        ]),
      );
    });

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(
        mkBlocks([
          ['b2', 'B'],
          ['b1', 'A'],
        ]),
      );
    });
    expect(restored).toEqual(
      mkBlocks([
        ['b1', 'A'],
        ['b2', 'B'],
      ]),
    );
    // undo 后立刻 redo，应当回到「顺序反过来的状态」，证明顺序变更可重做。
    act(() => {
      restored = result.current.redo(
        mkBlocks([
          ['b1', 'A'],
          ['b2', 'B'],
        ]),
      );
    });
    expect(restored).toEqual(
      mkBlocks([
        ['b2', 'B'],
        ['b1', 'A'],
      ]),
    );
  });

  it('多次连续 commit：undo 逐次回退、不跨步丢弃中间态', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', '']])),
    );

    // 模拟三种独立的结构性变更（样式 / 字号 / 颜色 等三步）
    act(() => {
      result.current.commit(
        mkBlocks([['b1', '']]),
        mkBlocks([['b1', 'step1']]),
      );
    });
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'step1']]),
        mkBlocks([['b1', 'step2']]),
      );
    });
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'step2']]),
        mkBlocks([['b1', 'step3']]),
      );
    });

    // undo 三次，每次只回退一步，最终回到原始空白。
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'step3']]));
    });
    expect(restored).toEqual(mkBlocks([['b1', 'step2']]));

    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'step2']]));
    });
    expect(restored).toEqual(mkBlocks([['b1', 'step1']]));

    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'step1']]));
    });
    expect(restored).toEqual(mkBlocks([['b1', '']]));
    expect(result.current.canUndo).toBe(false);
  });

  it('初始 blocks 作为 baseline 不入栈 —— canUndo 初始恒 false', () => {
    // 模拟「首次加载」场景：用户没做任何操作时 undo 按钮应不可点。
    const { result } = renderHook(() =>
      useEditorHistory(
        mkBlocks([
          ['b1', 'init'],
          ['b2', 'init2'],
        ]),
      ),
    );

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    // 仅当发生了一次 commit 才亮起。
    act(() => {
      result.current.commit(
        mkBlocks([
          ['b1', 'init'],
          ['b2', 'init2'],
        ]),
        mkBlocks([
          ['b1', 'edited'],
          ['b2', 'init2'],
        ]),
      );
    });
    expect(result.current.canUndo).toBe(true);
  });

  it('样式字段变更（style.heading 等）作为结构性 commit 正常入栈', () => {
    // 直接模拟 applyBlockHeading 的两步：第一步 skipHistory (中间态),
    // 第二步正常 commit —— 整体只产生一条 history 条目。
    // 但本 hook 不感知 skipHistory，所以测试主题：
    // 任一 commit 后 canUndo=true，且 undo 一次即回到 prev。
    const initialBlock: EditorBlock = {
      ...(mkTextBlock('b1', 'title') as object),
      heading: null,
    } as unknown as EditorBlock;

    const { result } = renderHook(() => useEditorHistory([initialBlock]));

    // 用户把 heading 切到 h1（最终态）
    const nextBlock: EditorBlock = {
      ...(mkTextBlock('b1', 'title') as object),
      heading: 'h1',
    } as unknown as EditorBlock;

    act(() => {
      result.current.commit([initialBlock], [nextBlock]);
    });

    expect(result.current.canUndo).toBe(true);

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo([nextBlock]);
    });
    expect(restored).toEqual([initialBlock]);
    expect((restored as EditorBlock[] | null)?.[0]).toHaveProperty(
      'heading',
      null,
    );
  });

  it('coalesce=text 仅合并连续 text 输入；中间夹结构性 commit 应重置合并窗口', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', '']])),
    );

    // 用户连续输入 ab (2 次 text commit)
    act(() => {
      result.current.commit(mkBlocks([['b1', '']]), mkBlocks([['b1', 'a']]), {
        coalesce: 'text',
      });
    });
    act(() => {
      result.current.commit(mkBlocks([['b1', 'a']]), mkBlocks([['b1', 'ab']]), {
        coalesce: 'text',
      });
    });

    // 一次结构性变更：例如加粗整段 —— 由于 next 与 prev text 一致但 style
    // 不同,我们用 text 不变的结构变更模拟（实际场景中 style.bold 等字段
    // 会变化,我们用 mkTextBlock 简化只要 id/type/heading 这些可视字段相同,
    // 内容比较仍然 non-equal —— 注入一点点 text 变化触发入栈）。
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'ab']]),
        mkBlocks([['b1', 'abb']]),
      );
    });

    // 再继续输入 c
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'abb']]),
        mkBlocks([['b1', 'abbc']]),
        { coalesce: 'text' },
      );
    });

    // undo 链应当 step-wise 退化：abbc → abb(结构变更后基线) → ab(初始 text window) → ''
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'abbc']]));
    });
    expect(
      (restored as EditorBlock[] | null)?.[0]?.data &&
        ((restored as EditorBlock[] | null)?.[0]?.data as { text: string })
          .text,
    ).toBe('abb');

    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'abb']]));
    });
    expect(
      (restored as EditorBlock[] | null)?.[0]?.data &&
        ((restored as EditorBlock[] | null)?.[0]?.data as { text: string })
          .text,
    ).toBe('ab');
  });

  // ----- 程序性回流 no-op 拦截（针对「首次加载 undo 就亮」bug） -----

  it('no-op commit（prev 与 next 内容等价）：不入栈，canUndo 保持 false', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    // 模拟 focus / setValue 触发的等价 onChangeHtml：text 完全没变, 只是
    // React state 创建了新对象（runs/status 切片差异但 text 一致）。
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'init']]),
      );
    });

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('no-op commit 不会污染后续真实 commit 的 undo 链', () => {
    const { result } = renderHook(() =>
      useEditorHistory(mkBlocks([['b1', 'init']])),
    );

    // 中间任何次 no-op commit 不入栈
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'init']]),
      );
    });
    expect(result.current.canUndo).toBe(false);

    // 真实变更入栈
    act(() => {
      result.current.commit(
        mkBlocks([['b1', 'init']]),
        mkBlocks([['b1', 'changed']]),
      );
    });

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(mkBlocks([['b1', 'changed']]));
    });
    // undo 一次直奔原始 init，没有中间 no-op 干扰。
    expect(restored).toEqual(mkBlocks([['b1', 'init']]));
    expect(result.current.canUndo).toBe(false);
  });

  // ----- heading transaction（针对「Title 不能 undo 回普通段落」bug） -----
  //
  // hook 本身不感知 historyPrevOverride（那是 updateBlocks 层的语义），
  // 但可测「以 originalPrev 为 prev 的 commit,undo 一次回到 originalPrev」，
  // 这等价于 applyBlockHeading 走 historyPrevOverride 路径的行为。

  it('heading 切换 transaction：用 operation-start prev 入栈, undo 一次回到普通段落', () => {
    const { result } = renderHook(() =>
      useEditorHistory([
        {
          ...mkTextBlock('b1', 'hello'),
          data: {
            ...mkTextBlock('b1', 'hello').data,
            heading: null,
          },
        },
      ]),
    );

    const initialParagraph: EditorBlock[] = [
      {
        ...mkTextBlock('b1', 'hello'),
        data: { ...mkTextBlock('b1', 'hello').data, heading: null },
      },
    ];
    const headingMid: EditorBlock[] = [
      {
        ...mkTextBlock('b1', 'hello'),
        data: { ...mkTextBlock('b1', 'hello').data, heading: 'h1' },
      },
    ];
    const headingFinal: EditorBlock[] = [
      {
        ...mkTextBlock('b1', 'hello'),
        data: { ...mkTextBlock('b1', 'hello').data, heading: 'h1' },
      },
    ];

    // 模拟 applyBlockHeadingState 的中间态 —— 现实由 updateBlocks skipHistory
    // 直接绕开,这里也跳过(用 no-op commit 验证 hook 不会污染)。
    act(() => {
      result.current.commit(initialParagraph, initialParagraph);
    });

    // 模拟 applyBlockHeading 最终态:以「heading 操作开始前」(即 initialParagraph)
    // 作为 prev override 推入栈,而非中间态 headingMid。
    act(() => {
      result.current.commit(initialParagraph, headingFinal);
    });

    expect(result.current.canUndo).toBe(true);

    // undo 一次直奔「普通段落」,不应该停在 headingMid 中间态。
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo(headingFinal);
    });
    expect(restored).toEqual(initialParagraph);
    expect(
      (
        (restored as EditorBlock[] | null)?.[0]?.data as {
          heading?: string | null;
        }
      ).heading,
    ).toBe(null);
  });

  // ----- inline style 切换（针对「toolbar B 加粗没产生 undo」bug） -----
  //
  // isBlocksContentEqual 必须把 run.style.bold 等字段纳入比较，
  // 否则 toggleBold 后的 commit 被 no-op 拦截，用户感受「B 加粗后没 undo」。

  it('inline style 切换（toolbar B 加粗等）：commit 入栈，undo 回到非粗体', () => {
    const mkStyledBlock = (bold: boolean): EditorBlock =>
      ({
        id: 'b1',
        widgetKey: 'text',
        data: {
          text: 'hello',
          runs: [
            {
              text: 'hello',
              style: {
                align: 'left',
                bold,
                color: '#000000',
                fontFamily: 'system',
                fontSize: 14,
                italic: false,
                lineHeight: 20,
                size: 'md',
                strikethrough: false,
                underline: false,
              },
            },
          ],
          style: {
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
          },
          sourceNode: { type: 'text', text: 'hello' },
        },
      } as EditorBlock);

    const { result } = renderHook(() =>
      useEditorHistory([mkStyledBlock(false)]),
    );

    // 用户 toolbar 点 B：text 没变,仅 run.style.bold 从 false → true
    const next = mkStyledBlock(true);
    act(() => {
      result.current.commit([mkStyledBlock(false)], [next]);
    });

    expect(result.current.canUndo).toBe(true);

    // undo 一次直奔「非粗体」基线
    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo([next]);
    });
    expect(
      (
        (restored as EditorBlock[] | null)?.[0]?.data as {
          runs: Array<{ style: { bold: boolean } }>;
        }
      ).runs[0]?.style.bold,
    ).toBe(false);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
  });

  it('段落级 align 切换（左→居中）：text/runs 不变，但 commit 必须入栈，undo 应回到左对齐', () => {
    // Format 抽屉 → Align Left/Center/Right 只改 block.style.align，text 和
    // runs inline style 完全一致。若 isBlocksContentEqual 不比较 block.style，
    // 会被误判为 no-op 跳过 commit → 用户感受到「点 align 后 undo 按钮不可用 /
    // 点了不回滚」。
    const mkAlignBlock = (align: 'left' | 'center' | 'right'): EditorBlock =>
      ({
        id: 'b1',
        widgetKey: 'text',
        data: {
          text: 'hello',
          runs: [
            {
              text: 'hello',
              style: {
                align: 'left',
                bold: false,
                fontFamily: 'system',
                italic: false,
                size: 'md',
                strikethrough: false,
                underline: false,
              },
            },
          ],
          style: {
            align,
            bold: false,
            fontFamily: 'system',
            italic: false,
            size: 'md',
            strikethrough: false,
            underline: false,
          },
          sourceNode: { type: 'text', text: 'hello' },
        },
      } as EditorBlock);

    const { result } = renderHook(() =>
      useEditorHistory([mkAlignBlock('left')]),
    );

    // 用户点 Align Center：仅 block.style.align left → center
    const next = mkAlignBlock('center');
    act(() => {
      result.current.commit([mkAlignBlock('left')], [next]);
    });

    expect(result.current.canUndo).toBe(true);

    let restored: EditorBlock[] | null = null;
    act(() => {
      restored = result.current.undo([next]);
    });
    expect(
      (
        (restored as EditorBlock[] | null)?.[0]?.data as {
          style: { align: string };
        }
      ).style.align,
    ).toBe('left');
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
  });
});
