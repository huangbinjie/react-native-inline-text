# 富文本 JSON 兼容性说明

## 契约形状

推荐保存 `prepareSave()` 返回的 `bodyJson` 字符串。它包含 `root` 对象和有序的 `children`。读取时也接受直接序列化的根节点。

```json
{
  "root": {
    "type": "root",
    "children": [
      {
        "type": "katana-paragraph",
        "children": [{ "type": "extended-text", "text": "Hello" }]
      }
    ]
  }
}
```

## 默认节点与历史别名

应用通过 `RteDefinitionsProvider` 注册默认定义。使用宿主自定义节点时，编辑和预览应使用相容的定义集。

| 内容 | 默认读取的节点 |
| --- | --- |
| 段落 | `katana-paragraph`、`paragraph` |
| 标题与引用 | `heading`、`extended-heading`、`quote`、`extended-quote` |
| 列表 | `list`、`listitem`、`extended-listitem` |
| 行内文字 | `text`、`extended-text`、`emoji`、`hashtag` |
| 普通链接 | `link`、`autolink` |
| 行内占位 | `variable`、`tab`、`linebreak` 及其兼容别名 |

标题的 `tag` 记录 `h1` 至 `h6`。缺少有效 `tag` 的标题按 `h2` 读入。显式字号、行高和其他字体样式可以覆盖预设。

默认节点集按节点类型和定义表解析。媒体、表格和其他结构块可以由宿主定义。未知块以原节点保留，已有子节点可参与查看态渲染。需要编辑字段或保证某种节点的精确往返时，应在宿主注册相应 codec。

## 读入与保存

- 编辑器可能用 codec 重建已知节点。不要用 JSON 字符串相等判断语义一致。对需要兼容的字段，应为对应 codec 编写往返测试。
- 块级风格和行内风格分别保存在相应 JSON 节点。标题大小同时受 `tag` 默认排版与显式 `font-size` 影响。应用展示时应区分标题级别和字号。
- `RichTextRenderer` 可接收旧 HTML 或纯文本。HTML 输入进入编辑器时可能降级成纯文本。对需要保留格式的外部 HTML，使用默认文本粘贴解析器或应用自己的导入适配。
- `toHtml()` 使用当前 Registry 做显式导出。需要导出前完成资源准备时先调用 `prepareSave()`。
- 应用默认的画布背景、字体就绪时的回退和控件状态属于呈现，保存内容以文档数据为准。

参见 [默认节点定义](../../src/components/molecules/editor-widgets/defaultWidgetDefinitions.ts)、[文档解析](../../src/components/molecules/editor/serialization/parseRichTextContent.ts)、[文档序列化](../../src/components/molecules/editor/serialization/serialize.ts)。
