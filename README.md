# dsh-markdown-enhanced-preview

[![npm version](https://img.shields.io/npm/v/dsh-markdown-enhanced-preview.svg)](https://www.npmjs.com/package/dsh-markdown-enhanced-preview)
[![CI](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/blob/main/LICENSE)

DSH 右侧栏 Markdown 文件预览增强插件：默认沿用 DSH 渲染，增加 Mermaid / PlantUML 图表、标题目录、Citation 按钮和图片灯箱，并可在工具栏切换 markstream-vue 基础渲染器。

**English:** Enhanced Markdown preview for the DeepSeek Harness right sidebar — DSH-native rendering plus Mermaid/PlantUML diagrams, an outline, citation buttons, an image lightbox, and a markstream-vue renderer switch.

![Markdown 增强预览示意：图表、代码块、标题目录、渲染器切换与图片灯箱](https://raw.githubusercontent.com/unknown3310v0/dsh-markdown-enhanced-preview/main/docs/preview.svg)

## 安装

需要 DSH Web 0.2.x、0.3.x 或 0.4.x（见[兼容性与依赖](#兼容性与依赖)）。从 npm 安装：

```bash
dsh plugin --profile <profile> add dsh-markdown-enhanced-preview
```

本地开发目录：

```bash
dsh plugin --profile <profile> add /path/to/dsh-markdown-enhanced-preview
```

也可以在应用内通过 **插件 → 添加插件 → 本地目录** 安装。

## 使用

在右侧栏打开任意 `.md` / `.markdown` 文件。查看器下拉框默认显示 **Markdown（增强）**；内置的 **Markdown** 仍可选择，选回它就是不带增强的纯 DSH 渲染。

预览工具栏上的按钮在 `DSH 渲染` 与 `markstream` 之间切换基础渲染器，偏好保存在浏览器本地，所有打开的 Markdown 预览共用。

工具栏的调色盘按钮打开预览主题选择器：亮色与暗色模式分别保存主题，默认均为「跟随默认」；悬停或键盘聚焦可临时预览，点击固定选择。

### 功能

- **默认 DSH 渲染**：正文使用宿主 `MarkdownText`，GFM、KaTeX、代码高亮、frontmatter 与本地图片解析与内置 Markdown 预览一致。
- **原始 HTML**：DSH 渲染模式同样支持常见安全 HTML 标签；`<details>` / `<summary>` 渲染为原生可折叠区块，支持嵌套、`open` 状态以及内部的 Markdown / Mermaid / PlantUML。段落与标题中的内联 HTML（如 `<u>`、`<mark>`、`<kbd>`）会直接渲染；事件属性、内联样式、`javascript:` URL 与 `script` / `iframe` 等危险内容会被过滤。验收样例见 [docs/HTML-RENDER-TEST.md](docs/HTML-RENDER-TEST.md)。
- **图表 fence**：`mermaid` 与 `plantuml` / `puml` 代码块渲染成图；Mermaid 在没有可用宿主/插件运行时时会使用插件自带的同源兜底；不使用 CDN，失败时显示源码和原因。
- **标题目录**：预览顶部提供可展开的目录，点击跳转；目录会随正文滚动高亮当前章节，打开时自动定位当前项；支持方向键、`Home`/`End`、`Esc` 和点击外部关闭。正文中手写的 `[文字](#标题)` 锚点链接同样支持点击滚动。
- **Citation 按钮**：`[citation:N]` 渲染为圆圈引用按钮，点击打开来源。
- **图片灯箱**：点击独立图片放大查看，`Esc` 关闭并返回原焦点。
- **Frontmatter 字段**：按 YAML 语法树显示顶层字段，保留 `1.0`、大整数等原始写法；非法 YAML 原样显示。
- **失败降级**：宿主渲染接口缺失或渲染异常时回退到 markstream-vue，并显示原因。
- **预览主题**：工具栏调色盘提供 32 套亮/暗色主题（11 套亮色 + 21 套暗色），默认跟随宿主样式；悬停/聚焦临时预览，选择结果按亮/暗模式分别存入本地。

### 原始 HTML 示例

````markdown
<details open>
<summary>flowchart</summary>

```mermaid
flowchart LR
  A --> B
```

</details>
````

预览时 `flowchart` 会作为折叠标题，展开后仍然是 DSH 渲染的 Mermaid 图表。

### 引用来源格式

支持两种写法，frontmatter 优先：

```yaml
---
title: 示例
citations:
  - https://example.com/a
  - https://example.com/b
---
```

frontmatter 中的 `citations` / `sources` / `references` / `citation` 可以是 YAML 列表、逗号分隔文本，或每行一个 URL 的 block scalar。也可以写在文档末尾：

```markdown
## 引用
1. [来源 A](https://example.com/a)
2. [来源 B](https://example.com/b)
```

找不到来源时，点击引用按钮会提示“未配置引用来源”。

## 兼容性与依赖

| 项目 | 说明 |
|---|---|
| DSH | `engines.dsh` 为 `>=0.2.0-rc.1 <0.5.0-0`；兼容 DSH 0.2.x、0.3.x 与 0.4.x，已在 0.2.0-rc.1、0.2.2-rc.5、0.2.3-alpha.4、0.2.3、0.3.0-rc.4 与 0.4.0-rc.1 上验证装载与客户端插件注册（0.4.0-rc.1 上还验证了 DSH 渲染与 Mermaid 渲染）。0.1.x 不在支持范围；0.5+ 未验证，manifest 暂不接受。 |
| Node | `engines.node` 为 `>=20`；CI 使用 Node 20 / 22 / 24。 |
| 运行面 | DSH Web 右侧栏文档预览；不添加工具或 CLI。Host 半在现有 `webServer` 上注册一条只读的 Mermaid 静态资源路由。 |

- **Mermaid**：优先复用页面已有的 `window.mermaid`；否则尝试同源 `/nebula-mermaid/vendor/mermaid.js`（由 Mermaid 图表插件提供）；再失败则请求本插件的同源兜底 `/dsh-markdown-enhanced-preview/vendor/mermaid.js`，运行时来自 `mermaid` 依赖，不打进 `lib/client.js`。全部不可用时显示源码与原因，不使用 CDN。
- **PlantUML**：使用同源 `/nebula-plantuml/render`（POST `{ encoded: base64 }`），需要 PlantUML 代理已启用。默认注入中文字体，作者显式写入 `skinparam defaultFontName` 时不覆盖；代理未启用时会提示设置 `NEBULA_PLANTUML_URL`。
- **宿主渲染接口**：运行时从页面模块表读取 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownText`、`MarkdownDelegateProvider` 与可选的 `FenceCodeBlock` / `FenceMathBlock`；包根与 `/client` 说明符都会尝试。取不到 `renderCode` fence 委托、导出不完整或渲染抛错时自动回退到 markstream-vue。
- **版本兼容**：DSH 0.2.2 起（含 0.2.x、0.3.x 与 0.4.x）提供完整 DSH 渲染与 HTML 能力；DSH 0.2.0 / 0.2.1 没有 Markdown fence 委托，插件会自动改用 markstream-vue，并在工具栏提示 DSH 渲染器不可用。0.2.3 起宿主客户端包动态化后，对包根或 `/client` 的读取都能工作。

## 已知限制

- 只接管 `.md` / `.markdown`；`.mdx` 不在内置 Markdown 渲染范围内，本插件也未扩展。
- 选回内置 `Markdown` 后没有增强功能。
- Citation 按钮本质上是带 `dsh-citation=N` 片段的普通 Markdown 链接，不是 DOM 后处理生成的独立控件。
- 标题目录从已渲染 DOM 的标题节点收集；流式渲染尚未完成时目录可能暂时为空或更新。
- 原始 HTML 采用标签/属性白名单，不是通用 HTML 引擎：`script`、`style`、`iframe`、表单控件等会被移除或丢弃内容；列表、引用、GFM 表格与脚注定义中的内联 HTML 仍按宿主原样显示，块级 HTML（如 `details`）以及段落、标题中的内联 HTML 会渲染；独立 HTML 注释可能按宿主文本显示，HTML 块内注释会被移除。
- 原始 HTML 元素内的文本仍交给 Markdown 解析，`*`、`_`、`$` 等符号可能被当作 Markdown/数学语法；Markdown 强调/链接语法横跨内联 HTML 标签时不保证合并为同一段格式。
- 原始 HTML 的 `<pre>` / `<code>` 是普通代码元素，没有 DSH 代码块的语法高亮与复制/换行工具条；原始 HTML 表格使用主题样式并提供横向滚动。
- markstream 模式由 markstream-vue 解析和渲染，与 DSH 渲染在边界语法、引用/脚注细节上可能存在差异；本地图片路径由插件预先重写成 `/api/file` URL。该模式没有打包 `stream-diffs`，代码块使用其轻量回退渲染；需要完整代码高亮与复制/换行工具条时请用 DSH 引擎（DSH 0.2.0 / 0.2.1 除外）。
- 不写入源文件；文件加载、分页、自动刷新和 tab 状态仍由宿主文档预览负责。
- 引擎偏好只保存在浏览器本地；换浏览器或清理站点数据后会回到默认 DSH 渲染。
- 主题偏好是全局设置，所有打开的 Markdown 预览共用同一主题；悬停预览是临时状态，不写入本地存储。
- 主题选择器优先复用宿主 `MenuSurface` / `SegmentedControl`，宿主不提供这些导出时使用内置控件。
- 自动化检查覆盖纯逻辑、构建与包内容；**界面视觉与交互没有浏览器自动化测试**，发版前需按贡献指南人工验收。

## 排障

- **查看器里没有「Markdown（增强）」**：确认插件已启用、DSH 版本满足 `engines.dsh`，然后重载窗口。
- **Mermaid / PlantUML 显示源码和错误**：Mermaid 已自带同源兜底；仍失败时确认依赖安装完整（`npm install` 会安装 `mermaid`），如果同时安装了 Mermaid 图表插件，检查其 `/nebula-mermaid/vendor/mermaid.js` 路由。PlantUML 需要 PlantUML 代理。错误文案会给出缺失项。
- **刚发版后安装到旧版本**：某些 pnpm 配置会跳过发布不足 24 小时的版本；可显式指定版本，例如 `dsh plugin --profile <profile> add dsh-markdown-enhanced-preview@<version>`。
- **DSH 渲染器不可用**：界面会提示回退到 markstream-vue。DSH 0.2.0 / 0.2.1 没有 `renderCode` fence 委托，出现该提示属于预期；更新到 0.2.2 及以上可使用完整 DSH 渲染。其他情况请附上 DSH 版本与提示文案提 issue。

## 开发与维护

大文件预览的瓶颈分析、优化方案与可复现的压测样例见 [docs/LARGE-FILE-PREVIEW.md](docs/LARGE-FILE-PREVIEW.md)。

```bash
npm install
npm run check     # 构建 + 单元测试 + 元数据/README/打包预检
```

贡献方式、DSH 兼容性更新、发版与 GitHub 维护规范见 [CONTRIBUTING.md](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/blob/main/CONTRIBUTING.md)，版本记录见 [CHANGELOG.md](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/blob/main/CHANGELOG.md)，市场条目说明见 [docs/MARKET.md](docs/MARKET.md)。

仓库：[unknown3310v0/dsh-markdown-enhanced-preview](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview) · [问题反馈](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/issues)

## 许可

[MIT](https://github.com/unknown3310v0/dsh-markdown-enhanced-preview/blob/main/LICENSE)
