# editor/hooks 维护约束

- 本模块协调编辑操作、历史、焦点、粘贴与视口。默认文本节点负责其自身按键与格式语义。
- 文档变更从所属作用域进入根历史。原生操作使用当前 controller，异步插入应保持原作用域。
- 工具栏打开时保留操作所需的选区。恢复焦点时尊重用户之后的选择。程序性内容替换应防止原生回流重复记录历史。
- 节点专属资源准备和副作用通过 Widget 运行时注册。

参见 [编辑、子文档与历史](../../editor-block-widget-architecture.md#编辑子文档与历史)、[保存准备](../../editor-block-widget-architecture.md#保存准备与副作用)、[历史 hook](../../../src/components/molecules/editor/hooks/useEditorHistory.ts)。
