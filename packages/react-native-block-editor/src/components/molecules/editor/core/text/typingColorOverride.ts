/**
 * typingColorOverride — color 抽屉 collapsed `setTypingColor` 软状态的纯逻辑层。
 *
 * 背景：editor 的 Color 抽屉在 collapsed caret 下通过 native command `setTypingColor(hex)`
 * 把新色写入 `typingAttributes[PearInlineColor]`，**不**改动 textStorage / React runs /
 * block.style。这是有意为之 —— collapsed 时没有可靠的 runs 区间可写，富文本引擎插件层
 * 不支持 inline run-level 上色。
 *
 * 但这导致 React state 与 native typingAttrs 失同步：toolbar 颜色按钮下划线色
 * (collapsed 时读 `block.style.color` = baseline) 不含 typing 色，用户 save 完不会立即
 * 反馈。这里用 React-side `typingColorOverrideEntry` 镜像软状态给 toolbar 视觉用。
 *
 * **失效规则**（这些时机代表 typing color 失效，必须重置）:
 *   - selectedTextBlock 切换 → blockId 不符
 *   - caret 移动 → start/end 不符
 *   - 用户输入字符 → textLength 不符
 *
 * 失效规则在本文件 `isTypingColorOverrideActive` 纯函数里实现 —— 不依赖 effect 重置
 * (React Compiler 禁止 effect 里 setState)，改成 derived state 在 render 时 inline 比对。
 *
 * ⚠️ **覆盖边界（务必看清）**：本模块只覆盖 React-side derived override 的失效规则，
 * **不**覆盖 native <---> JS sync 层（即 setTypingColor 写出去后 native 那边发生了什么
 * 跟 React state 是否同步）。垮 native 的 sync 失败场景（典型：submit 后 requestFocus
 * 触发 selectionChange → native clearTypingOverride 把刚设的 typingAttrs 清掉）
 * **jest 测不到**，需要 OC XCTest 或 E2E。详见
 * `core/text/typingColorOverride.test.ts` 顶部注释 + 最后一个 `describe.skip`
 * 用例说明。
 */

/**
 * typing 色软状态的 React-side 镜像。携带绑定上下文 (blockId/start/end/textLength)
 * 让它在切块/caret 移动/输入字符时自动失效。
 *
 * 由 `handleSubmitColor` / `handleRemoveColor` 在用户在 collapsed 抽屉里改色时设置。
 */
export interface TypingColorOverrideEntry {
  blockId: string;
  /** 抽屉打开时 caret 在块中的 start。null = 不严格匹配（容错）。 */
  start: number | null;
  /** 抽屉打开时 caret 在块中的 end。null = 不严格匹配（容错）。 */
  end: number | null;
  /** 抽屉打开时块的文本长度。typed char 会让长度变化 → override 失效。 */
  textLength: number;
  /** 用户在抽屉里选的 hex 色（不含 # 前缀差异，原样保存由调用方传入）。 */
  color: string;
}

/**
 * 抽屉外部的当前 selection / block 上下文，供 `isTypingColorOverrideActive` 比对用。
 *
 * 设计成显式接口而非读 React state，是为了让本函数能被测试单独驱动。
 */
export interface TypingColorOverrideContext {
  blockId: string | null | undefined;
  start: number | null | undefined;
  end: number | null | undefined;
  textLength: number | undefined;
}

/**
 * 判断 typing 色 override 当前是否生效 —— 必须四项上下文 (blockId / start / end /
 * textLength) 全部相等。任一不匹配即视作已失效。
 *
 * 注意 null 与 undefined 在这里的处理：entry 的字段只在显式构造时才可能是 null
 * （容错场景），context 的字段从 React state 来、可能是 undefined。这里把两者
 * 都视作「不严格」值并互补比较 (null == undefined 在 == 下成立，但 start/end
 * 可能合法为 0，不能用 falsy 比对，必须用 strict equality 加 null/undefined 归一)。
 */
export function isTypingColorOverrideActive(
  entry: TypingColorOverrideEntry | null,
  ctx: TypingColorOverrideContext | null | undefined,
): entry is TypingColorOverrideEntry {
  if (!entry || !ctx) {
    return false;
  }

  if (entry.blockId !== ctx.blockId) {
    return false;
  }

  // textLength undefined 也算失配（没有可对比的当前文本）。
  if (entry.textLength !== ctx.textLength || ctx.textLength == null) {
    return false;
  }

  // start/end 用 null/undefined 归一后比较 —— 容错「不严格」场景。
  // 但只要 entry 显式记了值 (即使是 0)，就严格要求 context 也是同一个值。
  if (!sameNullableNumber(entry.start, ctx.start)) {
    return false;
  }
  if (!sameNullableNumber(entry.end, ctx.end)) {
    return false;
  }

  return true;
}

/**
 * null/undefined/number 归一比较：null 和 undefined 视作「无值」互等；
 * 否则严格相等。注意 0 是有效值不能当 falsy 处理。
 */
function sameNullableNumber(
  a: number | null | undefined,
  b: number | null | undefined,
): boolean {
  const aIsNullish = a == null; // == 同时吃掉 null 和 undefined
  const bIsNullish = b == null;
  if (aIsNullish || bIsNullish) {
    return aIsNullish && bIsNullish;
  }
  return a === b;
}

/**
 * 解析 typing override 上下文 + entry，返回当前生效的 typing 色。
 * Override 失效时返回 null（让 caller fallback 到 baseline）。
 *
 * 这是 `RichTextEditor.tsx` 中 `effectiveTypingColorOverride` 内联计算的
 * 纯函数版本，方便测试和复用。
 */
export function resolveEffectiveTypingColor(
  entry: TypingColorOverrideEntry | null,
  ctx: TypingColorOverrideContext | null | undefined,
): string | null {
  return isTypingColorOverrideActive(entry, ctx) ? entry.color : null;
}
