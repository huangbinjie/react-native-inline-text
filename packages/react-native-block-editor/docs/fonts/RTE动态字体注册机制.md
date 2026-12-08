# 编辑器字体解析与动态注册

编辑器从文档的字体族、字重和斜体样式构建请求。已安装字体走平台解析。需要下载或动态注册的字体由宿主通过 `FontRuntime` 提供。

## 接入方式

从 `react-native-block-editor/runtime` 导入 `FontRuntime` 与 `FontRequest` 类型，通过 `RteFontRuntimeProvider` 为多个编辑器和预览提供同一实例。编辑器也接受 `fontRuntime` 属性。默认实现处理系统字体别名，并在 iOS 上将等宽字体别名解析为 Courier。

```tsx
import type { PropsWithChildren } from 'react';
import { RteFontRuntimeProvider } from 'react-native-block-editor';
import type { FontRuntime } from 'react-native-block-editor/runtime';

function DocumentFonts({
  runtime,
  children,
}: PropsWithChildren<{ runtime: FontRuntime }>) {
  return <RteFontRuntimeProvider runtime={runtime}>{children}</RteFontRuntimeProvider>;
}
```

## FontRuntime 契约

| 接口 | 职责 |
| --- | --- |
| `normalizeFamily(family)` | 将 CSS 或应用使用的字体族名称转成宿主的规范名称 |
| `resolveFamily(family, style)` | 返回当前可交给 React Native 的已就绪字体族，无法解析时可返回 `undefined` |
| `ensure({ family, weight, italic })` | 准备指定字体的资源并异步注册，返回是否就绪 |
| `subscribe(listener)` | 字体解析结果变化时通知，并返回取消订阅函数 |
| `fontFamilies` | 可选列表，向 HTML 渲染器声明额外支持的 CSS 字体族 |

宿主管理字体目录、下载、缓存、按字体 face 去除重复任务与原生注册。准备期间可返回回退字体。字体就绪时通知订阅者，编辑和预览会刷新呈现，序列化继续保留文档里的字体名与样式。

Widget 可调用 `useRteFont({ family, weight, italic })`，将返回的 `fontStyle` 用在 React Native 文字上。正文编辑和预览会自行收集已用字体的请求，应用可给字体选择界面提供自己的目录。

验证时先用未安装的字体打开文档，观察回退与注册后的显示，再检查重新打开的文档依然保留原字体族与字重。

源码见 [FontRuntime](../../src/components/molecules/editor/core/fonts/fontRuntime.ts)、[RteFontRuntimeProvider](../../src/components/molecules/editor/core/fonts/RteFontRuntimeContext.tsx)、[字体资源订阅](../../src/components/molecules/editor/core/fonts/useRteFontResources.ts)。
