# 富文本 JSON 契约摘要

- 宿主传入 `initialBodyJson`，编辑器返回 `prepareSave()` 的序列化正文。用返回值初始化下一次编辑，或交给 `RichTextRenderer` 做预览。
- 默认定义提供段落、标题、引用、列表、普通链接和基础行内节点。额外节点及其数据由宿主通过 Widget Registry 接入。
- `type` 是各 Widget 的 wire 标识。`heading` 和 `extended-heading` 节点用 `tag` 表示标题级别，显式文字样式可独立覆盖字号等默认值。
- HTML 可用于旧内容查看、粘贴或显式导出。两个端之间需要可靠往返的编辑数据优先用原始 JSON。
- 宿主拥有内容保存、权限和业务校验。运行实例、选区与历史是编辑时状态。

完整输入示例、节点别名和兼容规则见 [JSON 兼容说明](./RICH_TEXT_JSON_COMPATIBILITY.md)。
