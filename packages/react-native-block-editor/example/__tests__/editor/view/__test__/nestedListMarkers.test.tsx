/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { RichTextRenderer } from 'react-native-block-editor';

import { render } from '@test-harness/rteRender';

interface Fixture {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

/** inline 正文 run（wire 格式） */
function text(text: string): Fixture {
  return { type: 'extended-text', text, format: 0, style: '' };
}

/** 纯换行节点（wire 格式：web 序列化时子 list 前的 linebreak） */
function linebreak(): Fixture {
  return { type: 'linebreak' };
}

function emptyParagraph(): Fixture {
  return { type: 'katana-paragraph', children: [] };
}

/**
 * 嵌套宿主 item：无正文，children = [linebreak, 子list]（真实 wire 形态，
 * web Enter+Tab 产物）。linebreak 不得渲染成空白行。
 */
function hostItem(childList: Fixture, opts: { value?: number } = {}): Fixture {
  return {
    type: 'extended-listitem',
    value: opts.value ?? 1,
    indent: 0,
    format: '',
    children: [linebreak(), childList],
  };
}

/** 常规 item：inline 正文在 children 里，可选拖尾子 list / 仅拖尾 linebreak */
function listItem(
  text_: string,
  opts: {
    indent?: number;
    value?: number;
    childList?: Fixture;
    trailingBreak?: boolean;
  } = {},
): Fixture {
  const children: Fixture[] = [text(text_)];

  if (opts.childList) {
    // 真实 wire 形态：正文与拖尾子 list 之间带 linebreak（曾渲染成额外空白行）
    children.push(linebreak());
    children.push(opts.childList);
  } else if (opts.trailingBreak) {
    // 真实 wire 形态（扁平 indent）：有下一层的父级 item 拖尾 linebreak
    children.push(linebreak());
  }

  return {
    type: 'extended-listitem',
    value: opts.value ?? 1,
    indent: opts.indent ?? 0,
    format: '',
    children,
  };
}

function listNode(listType: 'bullet' | 'number', children: Fixture[]): Fixture {
  return {
    type: 'list',
    listType,
    tag: listType === 'number' ? 'ol' : 'ul',
    start: 1,
    indent: 0,
    children,
  };
}

/**
 * 样例 1（用户复现 case）：「• xxxx」下一项是嵌套宿主 →
 * 渲染应为「• xxxx」+ 新行「␣␣A. yyy」，绝不能出现「• A.」拼接。
 */
const hostItemBodyJson = JSON.stringify({
  root: {
    children: [
      listNode('bullet', [
        listItem('xxxx', { value: 1 }),
        hostItem(
          listNode('number', [
            listItem('yyy', { indent: 1, value: 1 }),
            listItem('zzz', { indent: 1, value: 2 }),
          ]),
          { value: 2 },
        ),
        listItem('back to bullet', { value: 3 }),
      ]),
    ],
    type: 'root',
  },
});

/**
 * 样例 2（真实 bodyJson 裁剪）：number(4 项) → 第 4 项嵌 bullet 两层。
 * 第 4 项有正文「第四项」，子 list 挂 children 尾部 —— 非 host，
 * 正常画 4.，子 list 内容换行缩进渲染。
 */
const mixedNestedBodyJson = JSON.stringify({
  root: {
    children: [
      listNode('number', [
        listItem('第一项', { value: 1 }),
        listItem('第二项', { value: 2 }),
        listItem('第三项', { value: 3 }),
        listItem('第四项', {
          value: 4,
          childList: listNode('bullet', [
            listItem('表述清晰', {
              indent: 1,
              value: 1,
              childList: listNode('bullet', [
                listItem('不要攻击', { indent: 2, value: 1 }),
              ]),
            }),
          ]),
        }),
      ]),
    ],
    type: 'root',
  },
});

describe('RichTextRenderer 嵌套列表（对齐 web marker 规则）', () => {
  it('嵌套宿主 item 不画自身 marker：• xxxx 下一行是缩进的 A. yyy（非「• A. yyy」）', () => {
    const { getByText, getAllByText, queryByText, queryAllByText } = render(
      <RichTextRenderer bodyJson={hostItemBodyJson} />,
    );

    // 宿主项文本与其子项各自独立成行
    expect(getByText('xxxx')).toBeTruthy();
    expect(getByText('yyy')).toBeTruthy();
    expect(getByText('zzz')).toBeTruthy();
    expect(queryByText('• A.')).toBeNull(); // 绝不拼接 marker

    // marker 各就各位；bullet 两个顶层项各一个 •；number 二层 1./2. → A./B.
    expect(getAllByText('•')).toHaveLength(2);
    expect(getByText('A.')).toBeTruthy();
    expect(getByText('B.')).toBeTruthy();

    // 子 list 前的 linebreak 不产生空白行：树里没有独立 '\n' 文本节点
    expect(queryAllByText('\n')).toHaveLength(0);
  });

  it('有正文的 item 挂尾置子 list：正常画 marker（4.），子项换行缩进（◦/▪）', () => {
    const { getByText } = render(
      <RichTextRenderer bodyJson={mixedNestedBodyJson} />,
    );

    expect(getByText('1.')).toBeTruthy();
    expect(getByText('4.')).toBeTruthy();
    expect(getByText('◦')).toBeTruthy(); // 二层 bullet
    expect(getByText('▪')).toBeTruthy(); // 三层 bullet
    expect(getByText('表述清晰')).toBeTruthy();
    expect(getByText('不要攻击')).toBeTruthy();
  });

  it('正文被 katana-paragraph 包装时，挂子 list 的父项仍保留 marker', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            {
              type: 'extended-listitem',
              value: 1,
              indent: 0,
              children: [
                {
                  type: 'katana-paragraph',
                  children: [text('父级正文')],
                },
                listNode('number', [
                  listItem('子级正文', { indent: 1, value: 1 }),
                ]),
              ],
            },
          ]),
        ],
        type: 'root',
      },
    });

    const { getByText } = render(<RichTextRenderer bodyJson={bodyJson} />);

    expect(getByText('1.')).toBeTruthy();
    expect(getByText('父级正文')).toBeTruthy();
    expect(getByText('A.')).toBeTruthy();
    expect(getByText('子级正文')).toBeTruthy();
  });

  it('listitem 通过 extended-listitem wrapper 间接挂子 list 时，不渲染 wrapper marker', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            {
              type: 'extended-listitem',
              value: 5,
              indent: 0,
              children: [
                {
                  type: 'extended-listitem',
                  value: 2,
                  indent: 1,
                  children: [
                    listNode('number', [
                      listItem('表述清晰', { indent: 1, value: 1 }),
                    ]),
                  ],
                },
              ],
            },
          ]),
        ],
        type: 'root',
      },
    });

    const { getAllByText, getByText, queryByText } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(queryByText('5.')).toBeNull();
    expect(getByText('A.')).toBeTruthy();
    expect(getByText('表述清晰')).toBeTruthy();
  });

  it('空 item 后紧跟无正文子 list 宿主时，合并到空 item 并保留 marker', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('bullet', [
            {
              type: 'extended-listitem',
              value: 1,
              indent: 3,
              children: [],
            },
            {
              type: 'extended-listitem',
              value: 3,
              indent: 3,
              children: [
                listNode('number', [
                  listItem('先听对方说什么', { indent: 3, value: 2 }),
                ]),
              ],
            },
          ]),
        ],
        type: 'root',
      },
    });

    const { getAllByText, queryByText, getByText } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(queryByText('•')).toBeTruthy();
    // view marker 与 edit 一致：忽略 wire value，按当前 list 层级从 1 计数。
    expect(getAllByText('i.').length).toBeGreaterThan(0);
    expect(getByText('先听对方说什么')).toBeTruthy();
  });

  it('深层空 item 后紧跟子 list 宿主时，保留 iv. 并渲染子级 1.', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            listItem('不要着急输出观点', { indent: 4, value: 1 }),
            listItem('123', { indent: 4, value: 2 }),
            listItem('123', { indent: 4, value: 3 }),
            listItem('', { indent: 4, value: 4 }),
            hostItem(
              listNode('number', [
                listItem('子级内容', { indent: 5, value: 1 }),
              ]),
              { value: 5 },
            ),
          ]),
        ],
        type: 'root',
      },
    });

    const { getByText } = render(<RichTextRenderer bodyJson={bodyJson} />);

    const parentMarker = getByText('iv.');

    expect(parentMarker).toBeTruthy();
    expect(parentMarker.parent?.children).toHaveLength(1);
    expect(getByText('1.')).toBeTruthy();
    expect(getByText('子级内容')).toBeTruthy();
  });

  it('listitem 内 paragraph 尾部的结构换行不在 iii. 与 iv. 之间制造空行', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            listItem('不要着急输出观点', { indent: 4, value: 1 }),
            {
              type: 'extended-listitem',
              value: 2,
              indent: 4,
              children: [
                {
                  type: 'katana-paragraph',
                  children: [text('123'), linebreak()],
                },
              ],
            },
            {
              type: 'extended-listitem',
              value: 3,
              indent: 4,
              children: [
                {
                  type: 'katana-paragraph',
                  children: [text('123')],
                },
              ],
            },
            listItem('', { indent: 4, value: 4 }),
            hostItem(
              listNode('number', [
                listItem('子级内容', { indent: 5, value: 1 }),
              ]),
              { value: 5 },
            ),
          ]),
        ],
        type: 'root',
      },
    });

    const { getAllByText, queryAllByText } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(getAllByText('123')).toHaveLength(2);
    expect(queryAllByText('\n')).toHaveLength(0);
  });

  it('空 paragraph + 子 list 的 host 不额外生成 v. 或 III. marker', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            listItem('iii', { indent: 4, value: 3 }),
            listItem('', { indent: 4, value: 4 }),
            {
              type: 'extended-listitem',
              value: 5,
              indent: 4,
              children: [
                emptyParagraph(),
                listNode('number', [
                  listItem('child', { indent: 5, value: 1 }),
                ]),
              ],
            },
          ]),
          listNode('number', [
            listItem('', { indent: 3, value: 2 }),
            {
              type: 'extended-listitem',
              value: 3,
              indent: 3,
              children: [
                emptyParagraph(),
                listNode('number', [
                  listItem('nested', { indent: 4, value: 1 }),
                ]),
              ],
            },
          ]),
        ],
        type: 'root',
      },
    });

    const { getAllByText, getByText, queryByText } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(getAllByText('i.').length).toBeGreaterThan(0);
    expect(queryByText('v.', { exact: true })).toBeNull();
    const secondLevelMarker = getByText('I.');
    expect(secondLevelMarker).toBeTruthy();
    expect(queryByText('III.', { exact: true })).toBeNull();
    expect(getByText('1.')).toBeTruthy();
    expect(getAllByText('i.').length).toBeGreaterThan(0);

    // marker 列仍需保留最小宽度，避免短 marker 在不同字体下发生布局抖动。
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const markerStyle = (secondLevelMarker.props as any).style as any[];
    const markerWidth = markerStyle.reduce(
      (width, style) =>
        typeof style?.width === 'number' ? style.width : width,
      0,
    );
    expect(markerWidth).toBeGreaterThanOrEqual(28);
  });

  it('深处层级 number：五层 i.（罗马），跨类型不受父链影响', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            hostItem(
              listNode('number', [
                listItem('l2', {
                  indent: 1,
                  value: 1,
                  childList: listNode('number', [
                    listItem('l3', {
                      indent: 2,
                      value: 1,
                      childList: listNode('number', [
                        listItem('四层罗马', {
                          indent: 3,
                          value: 1,
                          childList: listNode('number', [
                            listItem('五层小罗马', { indent: 4, value: 1 }),
                          ]),
                        }),
                      ]),
                    }),
                  ]),
                }),
              ]),
              { value: 1 },
            ),
          ]),
        ],
        type: 'root',
      },
    });

    const { getByText } = render(<RichTextRenderer bodyJson={bodyJson} />);

    // 顶层 host 缩进后从二层开始（A.），带正文项直达五层 i.
    expect(getByText('A.')).toBeTruthy();
    expect(getByText('a.')).toBeTruthy();
    expect(getByText('I.')).toBeTruthy();
    expect(getByText('i.')).toBeTruthy();
  });

  it('罗马数字 marker（ii./iii./iv.）不折行：marker 列宽随最长 marker 放宽', () => {
    // 外层 depth 5（小罗马 i. ii. iii. iv.），嵌套 depth 6（回到 1.）——
    // 用户真实 bodyJson 形态。固定 28px 列宽下 ii./iii./iv. 的点会被
    // 折到下一行（marker 断成「ii」+「.」两行），列宽必须按最长 marker 放宽。
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            hostItem(
              listNode('number', [
                hostItem(
                  listNode('number', [
                    hostItem(
                      listNode('number', [
                        hostItem(
                          listNode('number', [
                            listItem('xxx', { indent: 4, value: 1 }),
                            listItem('yyy', { indent: 4, value: 2 }),
                            listItem('zzz', { indent: 4, value: 3 }),
                            listItem('尾项正文', {
                              indent: 4,
                              value: 4,
                              childList: listNode('number', [
                                listItem('nested-1', { indent: 5, value: 1 }),
                              ]),
                            }),
                          ]),
                          { value: 1 },
                        ),
                      ]),
                      { value: 1 },
                    ),
                  ]),
                  { value: 1 },
                ),
              ]),
              { value: 1 },
            ),
          ]),
        ],
        type: 'root',
      },
    });

    const { getByText } = render(<RichTextRenderer bodyJson={bodyJson} />);

    // marker 完整成串：断言整串文本存在（若折行，Text 拆行后整串查询仍命中
    // 同一 Text 节点 —— 再用布局宽度断言列宽确实放宽）
    expect(getByText('i.')).toBeTruthy();
    expect(getByText('ii.')).toBeTruthy();
    expect(getByText('iii.')).toBeTruthy();
    expect(getByText('iv.')).toBeTruthy();
    expect(getByText('1.')).toBeTruthy();

    // 列宽断言：marker Text 的样式 width ≥ 最长 marker iii. 的实际宽度
    // （等宽 14 号单字符 ≈ 8.4px，iii. = 4 字符 ≈ 33.6px + 8px 间距）
    const markerEl = getByText('iii.');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const styleArr = (markerEl.props as any).style as any[];
    const markerWidth = styleArr.reduce(
      (w, s) => (typeof s?.width === 'number' ? s.width : w),
      0,
    );
    expect(markerWidth).toBeGreaterThanOrEqual(4 * 14 * 0.6 + 8);
  });

  it('扁平 indent 形态：父级 item 拖尾 linebreak 不产生 gap 空行', () => {
    // 真实 wire 形态（web Lexical 扁平 indent）：同一 list 内所有 item，
    // 层级写在 indent 上；有下一层的父级 item children = [text, linebreak]
    // （拖尾换行标记层级），叶子项无拖尾。渲染后父级行下不能多空行。
    const bodyJson = JSON.stringify({
      root: {
        children: [
          listNode('number', [
            listItem('顶层', { indent: 0, value: 1, trailingBreak: true }),
            listItem('二层A', { indent: 1, value: 1, trailingBreak: true }),
            listItem('三层a', { indent: 2, value: 1 }),
            listItem('三层I', { indent: 2, value: 2 }),
          ]),
        ],
        type: 'root',
      },
    });

    const { getByText, queryAllByText } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(getByText('1.')).toBeTruthy();
    expect(getByText('A.')).toBeTruthy();
    expect(getByText('a.')).toBeTruthy();
    expect(getByText('b.')).toBeTruthy();

    // 拖尾 linebreak 被修剪：树里没有 '\n' 文本节点（修复前父级行下多 gap）
    expect(queryAllByText('\n')).toHaveLength(0);
  });
});
