/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node-set paste HTML adapter.
 */
/**
 * paste/inline — inline 装饰栈管理 + run 生成。
 *
 * 职责：
 * - 维护 `InlineStyleState`（bold/italic/underline/strike/link/color 深度栈）
 * - 从 state + 文本生成 `EditorTextRun`
 * - 在 token 流上收集 inline runs（`collectInlineRuns`）
 */
import type {
  EditorTextRun,
  EditorTextStyle,
} from '../../../editor/edit/types';
import {
  decodeHtmlEntities,
  extractHref,
  extractStyleValue,
} from './tokenizer';
import type { InlineStyleState, Token } from './types';

// ---------------------------------------------------------------------------
// state 构造
// ---------------------------------------------------------------------------

/**
 * 创建一个空的 inline state。
 *
 * state 是 token-by-token 更新的，用于在主循环 / collectInlineRuns /
 * list-item / blockquote 等多处独立维护一份 inline 装饰栈。
 */
export function createInlineState(): InlineStyleState {
  return {
    boldDepth: 0,
    colorStack: [],
    italicDepth: 0,
    linkStack: [],
    spanStyleStack: [],
    strikeDepth: 0,
    underlineDepth: 0,
  };
}

// ---------------------------------------------------------------------------
// run 生成
// ---------------------------------------------------------------------------

/**
 * 把当前 inline state 应用到一个 text 字符串，生成对应的 EditorTextRun。
 *
 * 与旧 pushRun 等价：多行文本会被拆成多段 + '\n' 占位 run。
 */
export function pushRunFromState(
  state: InlineStyleState,
  text: string,
  fallbackStyle: EditorTextStyle,
  runs: EditorTextRun[],
) {
  if (!text) {
    return;
  }

  const color = state.colorStack.length
    ? state.colorStack[state.colorStack.length - 1]
    : '';

  runs.push({
    link: state.linkStack.length
      ? { text, url: state.linkStack[state.linkStack.length - 1] }
      : null,
    style: {
      ...fallbackStyle,
      bold: state.boldDepth > 0,
      color: color || fallbackStyle.color,
      italic: state.italicDepth > 0,
      strikethrough: state.strikeDepth > 0,
      underline: state.underlineDepth > 0,
    },
    text,
  });
}

// ---------------------------------------------------------------------------
// inline tag 处理
// ---------------------------------------------------------------------------

/**
 * 处理一个 inline 装饰 tag，更新 state。
 *
 * 返回 true 表示已处理（caller 不应再做 pushRun），false 表示该 tag 不是
 * inline 装饰（不识别、跳过）。
 */
export function applyInlineTag(
  state: InlineStyleState,
  token: { closing: boolean; name: string; attrs: string },
): boolean {
  const { name, closing, attrs } = token;

  if (name === 'b' || name === 'strong') {
    state.boldDepth = Math.max(0, state.boldDepth + (closing ? -1 : 1));
    return true;
  }
  if (name === 'i' || name === 'em') {
    state.italicDepth = Math.max(0, state.italicDepth + (closing ? -1 : 1));
    return true;
  }
  if (name === 'u') {
    state.underlineDepth = Math.max(
      0,
      state.underlineDepth + (closing ? -1 : 1),
    );
    return true;
  }
  if (name === 's' || name === 'strike' || name === 'del') {
    state.strikeDepth = Math.max(0, state.strikeDepth + (closing ? -1 : 1));
    return true;
  }
  if (name === 'a') {
    if (closing) {
      state.linkStack.pop();
    } else {
      state.linkStack.push(extractHref(attrs));
    }
    return true;
  }
  if (name === 'span') {
    if (closing) {
      const prev = state.spanStyleStack.pop();
      if (prev) {
        if (prev.bold) {
          state.boldDepth = Math.max(0, state.boldDepth - 1);
        }
        if (prev.italic) {
          state.italicDepth = Math.max(0, state.italicDepth - 1);
        }
        if (prev.underline) {
          state.underlineDepth = Math.max(0, state.underlineDepth - 1);
        }
        if (prev.strike) {
          state.strikeDepth = Math.max(0, state.strikeDepth - 1);
        }
        if (prev.color !== null) {
          state.colorStack.pop();
        }
      }
    } else {
      const fontWeight = extractStyleValue(attrs, 'font-weight');
      const isBold =
        fontWeight === 'bold' ||
        fontWeight === '700' ||
        fontWeight === '800' ||
        fontWeight === '900';
      if (isBold) {
        state.boldDepth++;
      }

      const fontStyle = extractStyleValue(attrs, 'font-style');
      const isItalic = fontStyle === 'italic' || fontStyle === 'oblique';
      if (isItalic) {
        state.italicDepth++;
      }

      const textDecoration = extractStyleValue(attrs, 'text-decoration');
      const isUnderline = textDecoration?.includes('underline') ?? false;
      const isStrike = textDecoration?.includes('line-through') ?? false;
      if (isUnderline) {
        state.underlineDepth++;
      }
      if (isStrike) {
        state.strikeDepth++;
      }

      const color = extractStyleValue(attrs, 'color');
      if (color) {
        state.colorStack.push(color);
      }

      state.spanStyleStack.push({
        bold: isBold,
        color: color ?? null,
        italic: isItalic,
        strike: isStrike,
        underline: isUnderline,
      });
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 文本 token 处理
// ---------------------------------------------------------------------------

/**
 * 处理一个 text token：解码、拆行、用当前 state 生成 run 追加到 runs。
 */
export function pushTextFromState(
  state: InlineStyleState,
  raw: string,
  fallbackStyle: EditorTextStyle,
  runs: EditorTextRun[],
) {
  const decoded = decodeHtmlEntities(raw).replace(/\u200b/g, '');
  const segments = decoded.split(/\r\n|\r|\n/);

  segments.forEach((seg, idx) => {
    if (idx > 0) {
      pushRunFromState(state, '\n', fallbackStyle, runs);
    }
    if (seg) {
      pushRunFromState(state, seg, fallbackStyle, runs);
    }
  });
}

// ---------------------------------------------------------------------------
// collectInlineRuns — 块内 inline 内容收集
// ---------------------------------------------------------------------------

/**
 * 在 tokens 流上从 `start` 处开始累积 inline 装饰与文本 runs，直到遇到
 * `stop(name, closing) === true` 或到达 `end`。
 *
 * 用于 `<p>`、`<h1>`、`<li>` 等有显式块级开/闭标签的场景：从开标签之后
 * 收集 inline 内容到对应的闭标签，外层 caller 根据 consumed 跳过已处理 tokens。
 *
 * 注意：`applyInlineTag` 是按 token 单独应用的——状态栈保证多次嵌套也正确，
 * 因此 collectInlineRuns **一次** 就能把内部 inline 都解析完毕，不会重复。
 */
export function collectInlineRuns(
  tokens: Token[],
  start: number,
  end: number,
  fallbackStyle: EditorTextStyle,
  stop: (name: string, closing: boolean) => boolean,
): { consumed: number; runs: EditorTextRun[]; state: InlineStyleState } {
  const state = createInlineState();
  const runs: EditorTextRun[] = [];
  let i = start;

  while (i < end) {
    const token = tokens[i];

    if (token.kind === 'text') {
      pushTextFromState(state, token.raw, fallbackStyle, runs);
      i++;
      continue;
    }

    if (stop(token.name, token.closing)) {
      break;
    }

    if (token.name === 'br') {
      pushRunFromState(state, '\n', fallbackStyle, runs);
      i++;
      continue;
    }

    applyInlineTag(state, token);
    i++;
  }

  return { consumed: i - start, runs, state };
}
