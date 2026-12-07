/**
 * typingColorOverride — collapsed caret `setTypingColor` 软状态的 React-side derived
 * 失效规则。
 *
 * ## 失效规则（任一不匹配即视为 override 已失效）:
 *   - blockId
 *   - start
 *   - end
 *   - textLength
 *
 * ## ⚠️ 覆盖边界（务必看清，否则会误以为这套 test 锁了整条 typing-color 流程）
 *
 * 这套测试**只**覆盖 React-side `effectiveTypingColorOverride` 的 derived 比对逻辑：
 * 当 `typingColorOverrideEntry` 和当前 selection/textLength 满足某条件时返回某个色。
 * 这个层次确实是 invariant 且与 native 解耦。
 *
 * 但 **typing color 整条流程还包含 native → JS sync 部分，本测试不覆盖**:
 *
 *   1. JS `setTypingColor(hex)` → native `addTypingWithValue:` 写 typingAttrs — ✗ untested
 *   2. JS `requestSelectedTextFocus` → native selectionChange →
 *      `clearRemovedTypingAttributes` → `clearTypingOverride` — ✗ untested
 *      （2026-07-01 已确认这就是当前 reproduction 的真凶候选：focus 触发的
 *      selectionChange 把刚 setTypingColor 写的 typingAttrs 清掉，typed 字符走
 *      prev-char sync 拉回老色）
 *   3. native `manageTypingAttributesWithOnlySelection` → `getEntryIfPresent:` v2
 *      fallback → prev-char textStorage enumerate — ✗ untested
 *   4. eval React side `toolbarInlineStyle.color` 用 `effectiveTypingColorOverride`
 *      渲染 toolbar 下划线 — ✓ covered (下方 resolveEffectiveTypingColor test)
 *
 * 当前 reproduction 的真 bug 在 1~3 之间，**JS 单元测试无法覆盖 native<->JS sync**。
 * 这套 test 锁的不是 native sync 失败场景，只是 React-side 在 override 还活着时的
 * 渲染色计算。当前 reproduction 报「下划线变红」其实是 React-side **正确**行为
 * （entry.textLength 与 ctx.textLength 不符 → override 失效 → 回退 prev-char 真色）；
 * 报「字符仍是红色」才是 native 真凶。
 *
 * 要做 native sync regression 测试需要在 native OC 层做 (XCTest)，而不是 jest。
 */
import {
  type TypingColorOverrideEntry,
  isTypingColorOverrideActive,
  resolveEffectiveTypingColor,
} from '@rte-test/core/text/typingColorOverride';

// 工具：构造一个有效的 entry，用 spread 改个别字段快速覆盖场景。
const baseEntry: TypingColorOverrideEntry = {
  blockId: 'block-1',
  start: 5,
  end: 5,
  textLength: 10,
  color: '#000000',
};

describe('isTypingColorOverrideActive — submit typing color 后立即生效', () => {
  it('entry 与 ctx 全等 → 生效', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe(true);
  });

  it('entry start/end = 0 不被 falsy 误判失效（offset 0 是合法 caret 位置）', () => {
    const entryAtBlockStart: TypingColorOverrideEntry = {
      ...baseEntry,
      start: 0,
      end: 0,
    };
    expect(
      isTypingColorOverrideActive(entryAtBlockStart, {
        blockId: 'block-1',
        start: 0,
        end: 0,
        textLength: 10,
      }),
    ).toBe(true);
  });

  it('textLength = 0（空块首字符前 caret）也算有效上下文', () => {
    const entryAtEmptyBlock: TypingColorOverrideEntry = {
      blockId: 'empty-block',
      start: 0,
      end: 0,
      textLength: 0,
      color: '#000000',
    };
    expect(
      isTypingColorOverrideActive(entryAtEmptyBlock, {
        blockId: 'empty-block',
        start: 0,
        end: 0,
        textLength: 0,
      }),
    ).toBe(true);
  });

  it('entry 或 ctx 为 null → 失效（无上下文可比对）', () => {
    expect(isTypingColorOverrideActive(null, null)).toBe(false);
    expect(isTypingColorOverrideActive(baseEntry, null)).toBe(false);
    expect(
      isTypingColorOverrideActive(null, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe(false);
  });
});

describe('isTypingColorOverrideActive — 四项上下文任一不匹配即失效', () => {
  it('切块（切到别的 block）→ blockId 不符 → 失效', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-2',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe(false);
  });

  it('caret 移到块内别的位置 → start 不符 → 失效', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-1',
        start: 7,
        end: 7,
        textLength: 10,
      }),
    ).toBe(false);
  });

  it('caret 从 collapsed 变 range → end 不符 → 失效', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 8,
        textLength: 10,
      }),
    ).toBe(false);
  });

  it('用户输入字符 → textLength 不符 → 失效（typed char 已写进 runs，软状态过时）', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 11, // 输入了一个字符
      }),
    ).toBe(false);
  });

  it('textLength = undefined（缺当前块的尺寸）→ 失效（无可比对真值）', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: undefined,
      }),
    ).toBe(false);
  });

  it('blockId = undefined（无选中块）→ 失效', () => {
    expect(
      isTypingColorOverrideActive(baseEntry, {
        blockId: undefined,
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe(false);
  });
});

describe('isTypingColorOverrideActive — null/undefined 归一容错', () => {
  // 历史：cachedSelection?.start 可能是 undefined（drawerSelectionRef fallback 链
  // 取不到时），entry.start 可能是 null（handleSubmitColor 里 ?? null 写的）。
  // 两者语义都是「不严格匹配」，互等即可，不应误判 entry 失效。
  it('entry.start=null + ctx.start=undefined → 视作等价（互为 nullish）', () => {
    const entry: TypingColorOverrideEntry = {
      ...baseEntry,
      start: null,
      end: null,
    };
    expect(
      isTypingColorOverrideActive(entry, {
        blockId: 'block-1',
        start: undefined,
        end: undefined,
        textLength: 10,
      }),
    ).toBe(true);
  });

  it('entry.start=null + ctx.start=数字 → 不等价 → 失效', () => {
    const entry: TypingColorOverrideEntry = { ...baseEntry, start: null };
    expect(
      isTypingColorOverrideActive(entry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe(false);
  });
});

describe('resolveEffectiveTypingColor — derived value 解析', () => {
  it('override 生效时返回 entry.color', () => {
    expect(
      resolveEffectiveTypingColor(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBe('#000000');
  });

  it('override 失效（任何一项不匹配）时返回 null，让 caller fallback 到 baseline', () => {
    expect(
      resolveEffectiveTypingColor(baseEntry, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 11, // 已输入一个字符
      }),
    ).toBeNull();
  });

  it('entry = null（range submit 已清空）时返回 null', () => {
    expect(
      resolveEffectiveTypingColor(null, {
        blockId: 'block-1',
        start: 5,
        end: 5,
        textLength: 10,
      }),
    ).toBeNull();
  });
});

/**
 * Reproduction 时间线 — 用户实际触发的真实 bug 场景（2026-07-01 复现）。
 *
 * 序列：
 *   红 run "ABCDE" + collapsed caret 落在 C 后 (位置 2)
 *   → Color 抽屉里选黑 #000000 → submit
 *   → toolbar 「A 下面下划线」**变黑**（说明 React-side override 生效，预期）
 *   → 用户输入字符 X → **字符是红色**，下划线变回红色（bug）
 *
 * 真凶不在 React 层 —— 在 native sync：
 * submit 后 drawer 关闭触发 `requestSelectedTextFocus` → native selectionChange →
 * `InputAttributesManager.clearRemovedTypingAttributes` → (v3 patch)
 * `InlineColorStyle.clearTypingOverride` 把 setTypingColor 刚写的 #000000 清掉，
 * 之后 typed char 走 prev-char sync 拉回红 run 色 #FF0000。
 *
 * 下面这组测试覆盖**JS 重渲染期间**（textLength 还没变）override 必须保持有效 —— 这是
 * 防御性 invariant。**实际 typed char 时的色来自 native typingAttrs，jest 测不到**
 * （需要 OC XCTest，见 skip 用例说明）。
 */
describe('reproduction: 红色 run 后改黑色 submit — JS-side override 在 typed char 之前必须有效', () => {
  // 用户场景参数化：红 run "ABCDE"，collapsed caret 在位置 2。
  // 抽屉 submit 黑色 → 这就是 handleSubmitColor 写进 state 的 entry。
  const submittedEntry: TypingColorOverrideEntry = {
    blockId: 'block-red-run',
    start: 2,
    end: 2,
    textLength: 5, // "ABCDE"
    color: '#000000',
  };

  it('submit 之后、用户还没输入字符前：override 保持有效（toolbar 下划线 = 黑）', () => {
    // 这一帧 ctx.textLength 还是 5（未输入字符）。
    expect(
      isTypingColorOverrideActive(submittedEntry, {
        blockId: 'block-red-run',
        start: 2,
        end: 2,
        textLength: 5,
      }),
    ).toBe(true);
    expect(
      resolveEffectiveTypingColor(submittedEntry, {
        blockId: 'block-red-run',
        start: 2,
        end: 2,
        textLength: 5,
      }),
    ).toBe('#000000');
  });

  it('drawer 关闭后的 re-focus 触发 selectionChange — 在 JS 看来 start/end/textLength 都没变，override 仍应有效', () => {
    // requestSelectedTextFocus 把 caret 设在同位置 (2,2)。React state 里这些值
    // 不会变，override 必须仍然活着（否则 toolbar 下划线会在 submit 后立即沉回红色，
    // 连「A 下划线变黑」都看不到）。
    expect(
      isTypingColorOverrideActive(submittedEntry, {
        blockId: 'block-red-run',
        start: 2,
        end: 2,
        textLength: 5,
      }),
    ).toBe(true);
  });

  it('用户输入一个字符后：entry.textLength=5 vs ctx.textLength=6 → override 自动失效（typed char 已写进 runs）', () => {
    // 此时 typed char "X" 在位置 2，整块长度变成 6。
    // override 失效 → 下划线色 fallback 到 prev-char 红 run 的 #FF0000（正确行为，
    // 因为 React state 此时确实知道前字符是红色）。但 typed char 本身的颜色由
    // native typingAttrs 决定，jest 测不到 —— 见 skip 用例。
    expect(
      isTypingColorOverrideActive(submittedEntry, {
        blockId: 'block-red-run',
        start: 2, // caret 没动
        end: 2,
        textLength: 6, // 长度变了
      }),
    ).toBe(false);
  });
});

/**
 * 以下用例描述 bug 真身 —— JS 单元测试覆盖不了，标 skip 占位 + 说明需要什么测试。
 * 等 v3 native 修复落地 + 配套 XCTest 后才能落实。
 */
describe.skip('reproduction: typed char 颜色（需要 native XCTest，jest 测不到）', () => {
  it('submit 黑色 → 输入字符 → typed char 必须是 #000000（当前 bug：是红色）', () => {
    // 这条用例需要：
    // 1. 渲染组件
    // 2. mock native command `setTypingColor('#000000')` 写 typingAttrs[PearInlineColor]
    // 3. 模拟 requestSelectedTextFocus → native selectionChange
    // 4. 模拟 user input 'X'
    // 5. 断言 typed char 的 PearInlineColor attribute = '#000000'
    //
    // Jest 无法跨过 native 边界；这部分应该用 native XCTest 或 maestro E2E 测。
    // 当前 bug 的根因候选：selectionChange 触发 clearRemovedTypingAttributes →
    // v3 clearTypingOverride 把刚写的 #000000 清掉 → typed char 走 prev-char sync 拿到 #FF0000。
    //
    // 见 session memo: /memories/session/color-drawer-v3-native-repro.md
    expect(true).toBe(true);
  });
});
