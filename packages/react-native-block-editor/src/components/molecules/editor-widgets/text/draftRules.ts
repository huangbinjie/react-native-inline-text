/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text document emptiness for draft comparison.
 */
import { isString } from 'es-toolkit';
import { isArray, isObject } from 'es-toolkit/compat';

/**
 * 判断 bodyJson 是否表达"空的编辑器内容"。
 *
 * 两类输入视为空：
 *   - null / undefined / ''（服务端从未设置过描述的常见形态）
 *   - 规范化序列化的"仅一个空文本块"bodyJson（删除到空后 onChange 重排的产物）
 *
 * 后者的字符串形状随序列化字段演进可能变化（style 串、type 名等），
 * 因此用结构化解析后逐块判定，而不是 brittle 的字符串匹配。
 */
export function isSemanticallyEmptyEditorBody(
  bodyJson: string | null | undefined,
): boolean {
  if (!bodyJson) {
    return true;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyJson);
  } catch {
    // 解析失败按非空处理 —— 让上游走保守路径（不 silently drop 用户内容）
    return false;
  }

  const root = (parsed as { root?: unknown } | null)?.root;
  if (root == null || !isObject(root)) {
    // root 缺失/非对象：无法识别内容形态，按非空保守处理
    return false;
  }

  const rootKeys = Object.keys(root as Record<string, unknown>);
  const children = (root as { children?: unknown }).children;

  // 无 children 字段：只有空对象 {} 视为空；携带其他字段（如 {"a":1}）
  // 按**非空**保守处理 —— 未知的元数据可能是内容状态，宁可误报也勿漏。
  if (children === undefined) {
    return rootKeys.length === 0;
  }

  if (!isArray(children) || children.length === 0) {
    // children 为空数组：与 null/'' 不同，这是"结构化空"，两轮比较里
    // 与初始 null 同判为空，让「删除到完全无功内容」不产生变化。
    return true;
  }

  // 多于一个块（哪怕其余是空文本块）：块结构本身是用户可感知的内容状态
  // （ undo 栈、块选择都包含它），不判定为空。
  if (children.length > 1) {
    return false;
  }

  const node = children[0] as
    | { children?: unknown; type?: unknown }
    | null
    | undefined;
  if (!node) {
    return true;
  }

  // 唯一的块是文本段落：仅当其全部 inline 子节点文本剥空白后为空才视为空
  // （heading/tag/style 差异不影响"空"判定 —— 空的 h1 与空段落同样无内容）。
  if (node.type !== 'katana-paragraph' && node.type !== 'extended-quote') {
    // 其他块类型（media / embed / table / list 等）自身即内容
    return false;
  }

  const inlineChildren = node.children;
  if (!isArray(inlineChildren)) {
    return true;
  }

  return inlineChildren.every(child => {
    const text = (child as { text?: unknown } | null)?.text;
    if (!isString(text)) {
      // link 节点包着 children，递归看一层的 text
      const grandChildren = (child as { children?: unknown } | null)?.children;
      if (isArray(grandChildren)) {
        return grandChildren.every(gc =>
          isBlankText((gc as { text?: unknown })?.text),
        );
      }
      return false;
    }
    return isBlankText(text);
  });
}

function isBlankText(text: unknown): boolean {
  return isString(text) && text.trim().length === 0;
}
