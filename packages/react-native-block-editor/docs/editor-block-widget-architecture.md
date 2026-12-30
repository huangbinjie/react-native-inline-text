# Editor 架构：分层职责与接口边界

## 各层职责与调用接口

| 层 | 职责 | 入口 |
| --- | --- | --- |
| 应用宿主 | 提供初始文档、保存、草稿、字体服务和节点定义。实现工具栏与抽屉。 | [独立示例](../example/App.tsx)、[宿主控件](../src/controls.ts) |
| 编辑与预览 | 管理文档、选区、历史、布局、Registry 分发和保存准备。 | [RichTextEditor](../src/components/molecules/editor/RichTextEditor.tsx)、[RichTextRenderer](../src/components/molecules/editor/view/RichTextRenderer.tsx) |
| Widget | 声明节点协议、编解码、组件及编辑行为。使用运行时接口访问本块和子文档。 | [runtime](../src/components/molecules/editor/runtime.ts)、[Widget 类型](../src/components/molecules/editor/core/registry/types.ts) |
| 原生文本 | 编辑和显示带样式的文本，处理输入法、光标、选区及行框测量。 | [InlineTextInput](../src/components/molecules/editor/core/text/InlineTextInput.tsx)、[React Native Inline Text](../../react-native-inline-text/README.md) |

应用通过 `RteDefinitionsProvider` 提供 definitions。编辑器和预览分别据此创建 Registry，编辑器内部的子文档复用父级 Registry 和历史。应用可以为独立预览传入 `RichTextRenderer.widgetDefinitions`。

## 数据、索引与运行时

`bodyJson` 是持久化表示。`EditorBlock<TData>` 是编辑模型，包含 `id`、`widgetKey` 和由 Widget 定义的 `data`。JSON 节点的 `type` 通过 `wireType` 和 `wireTypes` 映射。未注册的块保留原始节点，具体兼容策略由定义该节点的一方维护。组件、native ref、订阅与临时加载状态留在运行时。参见 [编辑类型](../src/components/molecules/editor/edit/types.ts)、[JSON 兼容说明](./rich-text-editor/RICH_TEXT_JSON_COMPATIBILITY.md)。

| 概念 | 内容 |
| --- | --- |
| [WidgetRegistry](../src/components/molecules/editor/core/registry/WidgetRegistry.ts) | 定义、wire 匹配、视图索引、HTML adapter 与插入项 |
| [EditorBlockRegistry](../src/components/molecules/editor/core/context/EditorBlockRegistryContext.tsx) | 已挂载文本区域、焦点、选区和格式反馈 |
| [BlockInstance](../src/components/molecules/editor/core/runtime/BlockInstance.ts) | 当前块的快照、相邻块、判空状态与订阅 |
| [WidgetRuntime](../src/components/molecules/editor/core/runtime/WidgetRuntimeContext.ts) | 输入区域、子运行时、保存处理器的注册和释放 |

编辑列表保留稳定的块身份。行订阅自己的快照和状态，增删与移动才改变文档顺序。`useRteBlockState({ isEmpty })` 暴露 Widget 的内容状态，`undefined` 表示状态未知。

只执行命令的消费者使用 `useEditorActions` 以免随正文重渲染。需要完整文档订阅的消费者可使用 `useEditorCommands`。View 和 Edit 都通过 `useRteWidget().currentBlock` 访问块与相邻关系，当前模式决定快照是 wire node 还是编辑模型。参见 [命令上下文](../src/components/molecules/editor/core/context/EditorCommandsContext.tsx)。

## Widget 静态定义

从 `react-native-block-editor/runtime` 导入 `createRteWidgetDefinition`。每种节点的规则随定义一起维护。

| 字段 | 用途 |
| --- | --- |
| `key` | 编辑器内部 Widget 标识 |
| `wireType` / `wireTypes` / `matches` | 匹配 JSON 节点及历史别名。同类节点可用 `matches` 精确分发 |
| `kind` | 声明块级、行内、隐藏或透明节点 |
| `decode` / `encode` | 转换 wire node 与 Widget data |
| `component` / `view` | 提供编辑与预览投影 |
| `insert` / `selectionMenu` | 声明插入项与当前块的菜单 |
| `toHtml` / `htmlRenderers` | 支持按需 HTML 导出或旧 HTML 展示 |

编辑组件通过 `useRteEditContext` 获取 `data`、`getData` 和 `updateData`。菜单或异步回调执行时用 `getData()` 获取最新快照。只读组件通过 `useRteViewContext` 和 `useRteRenderChildren` 读取上下文并递归渲染。`mode` 决定当前组件可用的操作，`presentationMode` 供外观选择。

### inline 与 runs

行内节点通过 codec 映射到 `EditorTextRun[]`。编辑时将 runs 投影为原生 `StyledText`。保存时由各 codec 将 runs 重建为文档节点。宿主可以注册变量、标记或新的行内节点并声明自己的编解码。参见 [inlineTextCodec](../src/components/molecules/editor/core/text/inlineTextCodec.ts)。

## 节点归属与注册范围

[默认节点集](../src/components/molecules/editor-widgets/defaultWidgetDefinitions.ts) 包含段落、标题、引用、列表、普通文本链接与基础行内节点。`react-native-block-editor/text` 导出默认文本定义、工厂、序列化及粘贴解析，供宿主组合。媒体、表格、分栏、Tabs、书签和业务卡片由使用方注册。

普通文本默认字号为 14 pt。文本格式命令将 Title、Subtitle、Heading 分别映射到 `h1`（30 pt）、`h2`（20 pt）、`h3`（16 pt）。导入的显式字号可覆盖默认样式，以保留已有文档的视觉效果。重新选择预设时应用该预设的样式。参见 [默认标题排版](../src/components/molecules/editor/view/styles.ts)。

## 工具栏与抽屉

`RteEditorUiProvider` 从 `react-native-block-editor/controls` 导出。四个可选插槽可独立配置，嵌套 Provider 继承外层未覆盖的插槽。

| 插槽 | 由插件传入的编辑能力 |
| --- | --- |
| `TextControls` | 当前格式、工具栏状态、显示 Format 的回调和 `TextFormatCommands` |
| `LinkDrawer` | 链接草稿、提交、删除和关闭回调 |
| `ColorDrawer` | 当前颜色、最近颜色、提交、删除和关闭回调 |
| `InsertBlockDrawer` | 根块快照、选择和关闭回调。UI 退场后调用 `onClosed` 释放本次捕获的插入目标 |

按钮、图标、下拉、色板、抽屉、媒体选择后的业务流程由宿主实现。编辑命令、选区保留和回写模型由插件执行。参见 [界面接入示例](../example/controls/ExampleControls.tsx) 与 [交互约定](./rich-text-editor/交互设计.md)。

## 编辑、子文档与历史

`EditorBlockContent` 的 `placeholder` 和 `placeholderTextColor` 仅传给首块的原生文本输入框。输入法组合期间由原生输入框控制提示显隐，不写入内容和撤销历史。多块区域由调用方决定何时提供提示。

`singleLine` 让文本输入框横向滚动，将多行粘贴合并为单行纯文本。Enter 和 Shift+Enter 触发 `onSubmitEditing`，不拆分段落。宿主可调用目标 `EditorBlockContent` 的 `ref.current?.focus()` 定位到第一个可编辑文本块开头。已有的多块文档不会被自动合并。

`EditorBlockContent` 将 Widget 内的内容投影为子文档。局部更改通过 Widget 所属作用域逐级更新父块，进入根文档历史。`RteText` 封装常用的文本区域，编辑时接入子文档，查看时提供内容投影。相关源码见 [EditorBlockContent](../src/components/molecules/editor/core/EditorBlockContent.tsx)、[RteText](../src/components/molecules/editor/core/text/RteText.tsx)。

宿主回传刚收到的子文档变更时，子文档保留已挂载输入和选区。收到真正的外部正文替换时，才重新解码并同步 native 内容。`RteText` 可由 nodes、JSON、runs 或 HTML 初始化，编辑结果会提供对应的内容投影。

异步插入捕获操作开始时的作用域、选区和文档修订。用户之后移动焦点时，结果仍回到原插入位置。作用域被删除或替换时，编辑器拒绝写入失效目标。多块插入和结构性排序经文档命令提交，撤销和重做由根历史处理。

单块更改可以只记录该块，结构性操作记录顺序和内容快照。连续输入在历史合并窗口内合并。程序设置内容、撤销、重做与草稿恢复同步原生文本与选区，避免原生回流把同一个操作再次写入历史。参见 [useEditorHistory](../src/components/molecules/editor/hooks/useEditorHistory.ts)、[useEditorTextSelection](../src/components/molecules/editor/hooks/useEditorTextSelection.ts)。

## 保存准备与副作用

1. 宿主保存按钮调用 `await editorRef.current.prepareSave()`。
2. 插件等待原生内容同步和已注册 Widget 的保存准备，然后编码最新正文。
3. 宿主持久化返回的 `bodyJson`。需要 HTML 时可在准备完成后调用 `toHtml()`。
4. 使用返回的 JSON 作为下次打开时的 `initialBodyJson`。

Widget 可以用 `useRtePrepareSave` 注册异步准备，通过自己的 `getData` / `updateData` 读取和回写资源地址。准备失败会拒绝保存，宿主可保留编辑器供重试。`pickMedia` 返回选中的设备资产。权限、上传、资源整理和持久化属于应用。参见 [useRtePrepareSave](../src/components/molecules/editor/core/runtime/useRtePrepareSave.ts)、[pickMedia](../src/components/molecules/editor/utils/mediaPicker.ts)。

## 序列化、粘贴与 HTML

编辑和预览通过注册定义解释同一份 JSON。原生文本编辑使用结构化数据。HTML 主要用于只读兼容、粘贴和显式导出，旧 HTML 作为编辑输入时可以降级为文本。使用 `parsePasteHtmlToBlocks` 的 `parseEmbeddedElement` 把粘贴的特定元素映射为应用注册的块。

参见 [deserialization](../src/components/molecules/editor/serialization/deserialization.ts)、[serialize](../src/components/molecules/editor/serialization/serialize.ts)、[paste](../src/components/molecules/editor-widgets/text/paste/index.ts)。

## 选择菜单与排序

Widget 可以声明选择菜单、拖拽把手和缩放规则。编辑器管理选择框、命中、边缘滚动和拖拽预览。节点如何更新尺寸、对齐和业务字段由其定义处理。

`SortableBlockList` 支持纵向和网格排序。宿主可限制可拖动的项，让标题等固定项留在文档原位。面向网格的放置结果包含实际目标和前后区域，供宿主按自身布局规则解释。

参见 [选择控件类型](../src/components/molecules/editor/core/selection-menu/types.ts)、[SortableBlockList](../src/components/molecules/editor/core/SortableBlockList.tsx)。

## 原生输入与回归边界

- 输入和正文预览分别使用 `react-native-inline-text` 的 `RichTextInput` 和 `RichText`。输入范围以 UTF-16 单元表示，原生文本更新投影回 runs。
- `replaceContent` 同步内容和选区。`onContentReplace` 确认程序替换，避免旧缓冲区的变更污染新内容。`flushEdits` 在保存前同步待处理输入。
- 字形、行框和光标几何交给原生层。修改布局、自动折行、长按选区或输入法反馈后，使用 iOS 模拟器或实机验证。
- 保存验收应实际读取生成的 JSON，再重开编辑器，确认文本、格式、链接和预期保留的字段。
- 打包、类型检查与测试命令见 [安装与运行示例](../README.md#run-the-ios-example)。插件内的依赖和默认节点归属由 [editorBoundary 测试](../example/__tests__/editor/core/registry/editorBoundary.test.ts) 覆盖。
