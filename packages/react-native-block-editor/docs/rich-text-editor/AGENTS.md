# Editor 维护约束

## 依赖方向

- 编辑器内核拥有文档、选区、历史、Registry 分发与序列化。默认节点在 `editor-widgets/text` 集成这些能力。内核通过 definitions 取得节点规则。
- 应用专属 Widget、数据请求、上传、授权和主题服务留在宿主。工具栏与各种抽屉通过公开控件插槽接入。
- Widget 模型统一通过 `getData` / `updateData` 读写。运行时只负责输入区域、挂载和保存生命周期。子文档共享根历史与 Registry。
- 应处理已存在的文档别名，脏块重建时通过 codec 保留由对应节点承诺兼容的字段。
- 单元与集成测试放在独立示例。涉及 UIKit、原生同步、选区和显示几何的变更另做 iOS 验证。
- Android 的 `RtePortal` 直接复用 Paper 宿主和已有手势根。仅 iOS 使用 `FullWindowOverlay`，该组件在 Android 上会退化为高度为零的普通视图，导致键盘工具栏移出屏幕。
- `TextBlockFrame` 保留列表标记列以稳定输入框层级，仅为实际列表项渲染标记文字。Android 上零宽的空 `Text` 仍会参与高度测量，可能撑高标题行。

## 源码导航

| 内容 | 入口 |
| --- | --- |
| 编辑与预览 | [RichTextEditor](../../src/components/molecules/editor/RichTextEditor.tsx)、[RichTextRenderer](../../src/components/molecules/editor/view/RichTextRenderer.tsx) |
| 扩展接口 | [runtime](../../src/components/molecules/editor/runtime.ts)、[Widget 类型](../../src/components/molecules/editor/core/registry/types.ts) |
| 宿主控件 | [controls](../../src/controls.ts)、[iOS 示例](../../example/controls/ExampleControls.tsx) |
| 原生输入 | [core/text 约束](./core/text/AGENTS.md) |
| 历史和焦点 | [hooks 约束](./hooks/AGENTS.md) |
| 验证 | [从 tarball 安装并验证](../../README.md#run-the-ios-example) |
