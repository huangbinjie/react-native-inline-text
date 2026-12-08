# core/text 维护约束

- 本模块拥有通用 runs、结构化原生输入、区域和选区能力。标题、列表与引用的节点语义由默认文本定义提供。
- `RteText` 编辑时使用完整子文档。原生输入与 controller 处理文本 surface，native ref、替换确认与选区留在运行时。
- 编辑器投影原生文本时区分基础样式和每个 run 的样式。字体加载回退只改变呈现。
- 修改输入同步、光标或布局时，补充相关回归并验证原生表现。

参见 [inline 与 runs](../../../editor-block-widget-architecture.md#inline-与-runs)、[RteText](../../../../src/components/molecules/editor/core/text/RteText.tsx)、[InlineTextInput](../../../../src/components/molecules/editor/core/text/InlineTextInput.tsx)、[输入 controller](../../../../src/components/molecules/editor/core/runtime/EditableTextRegionController.ts)。
