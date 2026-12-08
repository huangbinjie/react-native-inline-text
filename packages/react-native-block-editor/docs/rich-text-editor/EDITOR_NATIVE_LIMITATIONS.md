# 原生文本编辑边界

当前编辑和只读预览分别使用 React Native Inline Text 的 `RichTextInput` 与 `RichText`。历史输入适配的限制需要以当前组件与示例重新验证。

## 结构化输入

- 文档节点由 Registry 分发给 Widget。原生文本组件接收的是 `StyledText`，由当前块的 runs 投影生成。
- 行内样式、链接和受保护标记通过结构化样式与注解承载。上标和下标是可表达的文字样式。
- 原生偏移以 UTF-16 单元计数。换行、代理对和标记区间应在实际输入、选择和保存的回归中验证。
- `replaceContent` 发送新内容及选区，`onContentReplace` 确认替换，`flushEdits` 为保存同步待处理输入。旧 HTML 的解析及导出与这条原生同步链路独立。

## 验收范围

UIKit 的真实光标、行高、软换行、输入法组合输入与选区菜单要在 iOS 模拟器或实机验证。Jest 适合验证文档投影、操作命令和保存结果。对修改原生边界的版本，应验证输入、格式、撤销和重做，并检查最新保存的 JSON 与重开状态。

参见 [原生输入适配](../../src/components/molecules/editor/core/text/InlineTextInput.tsx) 和 [React Native Inline Text](../../../react-native-inline-text/README.md)。
