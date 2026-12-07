/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text-node state, separate from the generic runs model.
 */
import type { EditorTextBlockData as RunsData } from "../../editor/edit/types";

import type { EditorBlock } from '../../editor/edit/types';

export type {
  EditorTextRun,
  EditorTextStyle,
  EditorTextSelectionRange,
  EditorTextLinkDraft,
} from '../../editor/edit/types';

/**
 * 段落级 heading 标签。
 *
 * 由 Format 抽屉切换：Title → h1，Subtitle → h2，Heading → h3，body→null。
 * 仅整段落（EditorTextBlock）级别携带，runs 不持有此字段
 * （heading 是 native UITextView 的 paragraphStyle 属性）。
 */
export type EditorTextHeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export interface EditorTextBlockData extends RunsData {
  /**
   * 段落级 heading（`<h1>`-`<h6>`），影响 native input 与只读 view 的字号/加粗。
   *
   * - 序列化：`buildEnrichedHtmlFromTextBlock` 根据 heading 输出对应标签，
   *   没有 heading 时输出 `<p>`
   * - 反序列化：`parseEnrichedHtmlToTextBlock` 提取首段 heading → 写回此字段
   * - React-Native-Render-Html 在只读态自动识别 `<h1>`..`<h6>` 走 `htmlTagStyles`
   */
  heading?: EditorTextHeadingTag | null;
  /**
   * 空的列表宿主项：自身不显示 marker，子 list 挂在该 item 下。
   * Web Lexical 用这种 item 表达 Enter + Tab 创建的嵌套列表锚点。
   */
  listHost?: boolean;
  /**
   * 段落是否处于 blockquote 引用态。与 heading 同为 article-level 段落形态,
   * 三者（heading / blockQuote / listType）按"互斥"切换：切到任一会清掉另两项。
   *
   * - **持久化**：`buildRichTextNodesFromEditorBlock` 会把带此标记的块序列化为
   *   `<extended-quote>` 节点（包裹 inline children），保存到 bodyJson 完整 round-trip。
   * - **native 永不参与**：iOS `BlockQuoteStyle` 会强制覆盖文字色（破坏用户色），
   *   本层永不调原生 `toggleBlockQuote`。给 native 的 HTML 永远是 `<p>` / `<h1>`。
   * - 视觉：`TextWidget` 渲染时若置 true 套一层左侧竖线外壳（纯 React 装饰）。
   * - 输入兼容：`parseEnrichedHtmlToTextBlock` 仍识别外层 `<blockquote>`，回写 true。
   */
  blockQuote?: boolean;
  /**
   * 段落所属 list 类型（无序列表/有序列表）。null 或 undefined 表示非列表项。
   *
   * 与 heading / blockQuote **互斥**：切到 list 时清掉另两项；list 块彼此
   * 相邻且 listType 相同才会被 serializer 合并成单个 `<list>` 节点。
   *
   * - **持久化**：连续相同 listType 的文本块合并为一个 `<list>` 节点,
   *   每个块对应一个 `<extended-listitem>` 子节点（`listType: 'bullet'` → tag
   *   'ul' / `'number'` → tag 'ol'，与 web bodyJson 一致）。
   * - **native 永不参与**：iOS `UnorderedListStyle`/`OrderedListStyle` 不可靠
   *   (有同 list toggle、退出 list 不清 marker 等历史 bug), 完全由 React 承担
   *   list marker 渲染。native 看到的 HTML 永远是普通 `<p>`。
   * - **Enter 继承**：list 块内按 Enter 切出的新块带原 listType（与 heading
   *   继承 rule 一致），保证用户能连续输入多 listitem。
   * - 视觉：`TextWidget` 渲染时根据 listType 显示 marker（•/数字）。
   */
  listType?: 'bullet' | 'number' | null;
  /**
   * 列表项在当前 list 结构中的绝对层级（0 起算）。
   *
   * 这是编辑态的 source of truth；`sourceNode.indent` 只作为旧 JSON 导入时的
   * 初始值，不能继续承载用户 Tab / Shift+Tab 后的可变状态。
   */
  listLevel?: number;
}
export type EditorTextBlock = EditorBlock<EditorTextBlockData> & {
  widgetKey: 'text';
};
