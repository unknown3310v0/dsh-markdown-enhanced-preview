# 更新日志

版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)，变更记录按 [Keep a Changelog](https://keepachangelog.com/zh-CN/) 的格式组织。

## [Unreleased]

## [0.7.2] - 2026-12-29

### Changed

- 扩展 DSH 兼容范围到 0.4.x：`engines.dsh` 统一为 `>=0.2.0-rc.1 <0.5.0-0`，并在 0.4.0-rc.1 上验证文档预览、DSH 渲染与 Mermaid 渲染。

## [0.7.1] - 2026-12-23

### Fixed

- 修正 `package-lock.json` 中 `semver` 的解析地址，固定为公共 `https://registry.npmjs.org/`，确保 GitHub Actions 的 `npm ci` 可运行。
- 仓库与发布物中不再包含内部 registry 域名；预检规则改为泛化匹配内部域名。

## [0.7.0] - 2026-12-23

### Added

- 扩展 DSH 兼容范围到 0.2.x（自 `0.2.0-rc.1`）与 0.3.x（自 `0.3.0-rc.1`），并更新 `engines.dsh` 的预发布版本联合范围。
- 宿主 `dsh-client-ui-primitives` 同时尝试包根与 `/client` 说明符，兼容 DSH 0.2.3 的客户端包动态化迁移。
- DSH 引擎将 `FenceCodeBlock` / `FenceMathBlock` 视为可选导出，缺失时使用轻量代码块占位；DSH 0.2.0 / 0.2.1 缺少 `renderCode` 委托时自动回退 markstream-vue。
- Host 半区同时支持直接 `webServer` 服务与 `reflect.get('webServer')` 读取，兼容不同 Cordis 版本。

### Changed

- 预览正文在宿主不提供 `useResource` 标准 Hook 时仍可渲染，不再因可选标准 prop 变化而崩溃。

## [0.6.0] - 2026-12-22

### Added

- DSH 渲染模式支持原始 HTML：`<details>` / `<summary>` 渲染为原生折叠区块，支持嵌套、`open` 状态及内部 Markdown / Mermaid / PlantUML；段落与标题中的内联 HTML 也直接渲染。
- 增加 HTML 标签/属性白名单与 URL 协议校验：丢弃 `script` / `style` / `iframe` 等危险内容，移除事件属性与内联样式，外链补齐 `target` / `rel`。
- 标题目录忽略关闭状态 `details` 中隐藏的标题，并在展开/收起后刷新。

### Fixed

- 修复包含折叠图表或内联 HTML 的 Markdown 在 DSH 渲染模式下显示原始标签的问题。
- 修复 CRLF 文档中代码围栏后的 HTML 不转换、`<embed>` 等 void/raw-text 元素吞掉后文，以及 citation / 锚点改写破坏 HTML 属性或 `<pre>` / `<code>` 内容的问题。

### Notes

- 原始 HTML 仅支持安全白名单子集；列表、引用、GFM 表格与脚注定义中的内联 HTML 仍保留宿主原样显示行为。
- 原始 HTML 元素内的文本仍按 Markdown 解析；原始 HTML 的 `<pre>`/`<code>` 不提供 DSH 代码块的高亮与工具条。

## [0.5.0] - 2026-12-22

### Changed

- 优化标题目录交互：打开时自动滚到当前章节并聚焦当前项；支持方向键、`Home`/`End`、`Esc` 和点击外部关闭；目录项字号/行高调整为 13px/22px，当前项保留浅底与加粗高亮。

## [0.4.1] - 2026-12-21

### Fixed

- 修复 DSH 渲染模式下正文手写 `#` 锚点链接被宿主过滤为纯文本、无法跳转的问题：在 DSH 预处理中把内页锚点改写为宿主保留的绝对 URL 标记，点击时再映射回标题滚动；markstream 保持原生锚点行为。

## [0.4.0] - 2026-12-21

### Added

- 正文中手写的 `#` 锚点链接支持点击滚动到对应标题：按标题归一化匹配，兼容中文、URL 编码和连字符标题，并以标题元素的 `id` / `name` 兜底；DSH 与 markstream 共用同一逻辑。

## [0.3.2] - 2026-12-21

### Added

- 标题目录会随正文滚动高亮当前章节，切换基础渲染器后仍保持正确映射。

### Fixed

- 提高标题目录与面板的层级，避免在 DSH 模式下被粘性代码块头遮挡。
- markstream-vue 引擎改用宿主 `--dsw-font-markdown-*` / `--dsh-content-font-size*` 令牌驱动正文、标题、标签与代码字体排版，宿主内容字号设置现在对 markstream 生效（Issue #8）。

## [0.3.1] - 2026-12-21

### Fixed

- 主题 CSS 不再覆盖字体族、字号、字重与行高（标题、正文、列表、表格、引用与行内代码），统一继承宿主 `MarkdownText` / markstream 的默认排版令牌，解决 Issue #8。

## [0.3.0] - 2026-12-21

### Added

- 预览主题：工具栏主题选择器、32 套亮/暗色主题、悬停/聚焦临时预览，以及按亮/暗模式分别持久化选择。
- 预览主题优先复用宿主 `MenuSurface` / `SegmentedControl`，缺少这些导出时使用内置降级控件。
- 增加全部主题色板完整性与作用域 CSS 测试。

### Fixed

- 主题选择器为宿主 `SegmentedControl` 提供稳定 `id` 并关联 tabpanel，补充主题列表方向键导航与选择/关闭后的焦点恢复。

### Changed

- README、CONTRIBUTING 与中英文 `locale` 元数据补充主题功能、全局偏好和第三方主题授权要求。

### Notes

- 主题 CSS 目前仍保留 `16px !important` 字号与固定字体族覆盖；后续将在 Issue #8 中改用宿主默认字号与字体令牌。

## [0.2.0] - 2026-12-21

### Added

- Mermaid 运行时增加同源兜底路由 `/dsh-markdown-enhanced-preview/vendor/mermaid.js`，运行时来自 `mermaid` 依赖；客户端继续优先使用页面或 Mermaid 图表插件的运行时。
- 增加 `apply()` 路由注册测试与真实 Mermaid 资源加载测试。
- 新增 `mermaid` 运行时依赖（仅 Host 同源兜底路由使用，不打入客户端 bundle）。
- 补充插件市场说明（`docs/MARKET.md`）、Issue 模板、Dependabot 配置与 `SECURITY.md`。

### Changed

- 依赖升级：`katex` 0.16.47 → 0.19.1，`markstream-vue` 2.0.37 → 2.0.38，`esbuild` 0.24.2 → 0.28.2，`react` / `react-dom` 18.3.1 → 19.3.1。
- 兼容 markstream-vue 2.0.38 的 D2 可选导入，并同步升级 `react-dom` 以匹配 React 19。
- 更新 README、CONTRIBUTING 与 `locale` 元数据中的 Mermaid 兜底、依赖和排障说明。

## [0.1.2] - 2026-12-18

### Added

- 增加 `npm run check` 预检脚本（`scripts/check.mjs`），覆盖清单、`cordis.patch.yml`、导出文件、locale 元数据、详情页、README 链接、资源大小、构建产物与 `npm pack` 文件列表。
- 增加 GitHub Actions CI（`.github/workflows/ci.yml`，Node 20 / 22 / 24）与 PR 模板。
- 增加 `CONTRIBUTING.md`，记录开发、DSH 兼容性、发版、依赖与市场条目维护规范。

### Changed

- 重构 README：补充安装、使用、兼容性、排障与验证范围；将实现与发版细节移到 `CONTRIBUTING.md`。
- 发布脚本改为执行统一预检后再打包，并在打包时跳过重复的 `prepack` 生命周期脚本。

### Fixed

- README 删除已失效的 `/api/dsh-diagrams/vendor/mermaid.js` 说明，仅保留实际由 Mermaid 图表插件提供的同源路径。
- 公开文档移除本机 registry 等环境相关描述。
- 修正 `npm view maintainers --json` 的字符串数组解析，避免误判维护者身份。

### Notes

- 本版本没有运行时行为变化。
- `npm audit --omit=dev` 仍报告 1 个 low 级 KaTeX 提示；修复需要升级到 0.19.x（semver-major），需在 markstream 数学渲染人工验收后单独处理。

## [0.1.1] - 2026-12-17

### Added

- `package.json` 增加 GitHub `repository`、`homepage`、`bugs` 元数据；README 增加仓库与问题反馈链接。

### Changed

- 发布脚本支持 `NPM_OTP`，并为 npm 的异步发布校验延长等待、校验 registry tarball 的 sha256。

## [0.1.0] - 2026-12-17

### Added

- 首次发布：右侧栏 Markdown 增强预览，默认使用 DSH `MarkdownText`。
- Mermaid、PlantUML / puml fence 渲染，带失败降级与错误提示。
- 标题目录、`[citation:N]` 引用按钮、图片灯箱。
- DSH 渲染与 markstream-vue 基础渲染器切换，偏好保存在本地。
- frontmatter 字段显示、本地图片 URL 重写与宿主渲染接口失败回退。
