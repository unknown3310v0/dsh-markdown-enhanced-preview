# 贡献与维护指南

本文件面向修改本仓库、发布新版本或维护 GitHub / 插件市场条目的维护者。用户使用说明见 [README.md](README.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 硬约定

1. `main` 分支必须保持可构建；任何 PR 都必须通过 CI 执行的 `npm run check`。
2. 已发布的 npm 版本内容不可变；不要移动已推送的 tag，不要 force-push 已有发布历史。需要修复就发新的补丁版本。
3. 不提交 token、凭据或私钥；公开文档与代码不写内网地址、内部主机名或个人绝对路径。
4. 界面可见文案必须同时维护中文和英文（`src/client/locales.ts`、`locale/*.json`、`docs/DETAIL*.md`）。
5. 不得写入用户的 Markdown 源文件；不得在日志或遥测中输出用户文档正文。新增外部请求必须同源、失败可见并提供降级。
6. 发版前必须运行 `npm run check`；涉及界面行为的改动必须在 DSH 中人工验收（见下方检查清单）。仓库没有浏览器自动化测试。
7. 依赖大版本升级、DSH 兼容范围变化、渲染器变更应单独提交 PR、单独发版，不与普通修复混在一起。

## 开发环境

- Node.js `>=20`（CI 覆盖 Node 20 / 22 / 24），使用 npm。
- 安装依赖：

```bash
npm ci
npm test          # 单元测试
npm run build     # 生成 lib/index.js 与 lib/client.js
npm run check     # 构建 + 单元测试 + 元数据/README/打包预检
```

- `lib/` 是构建产物，不要手改；修改 `src/` 后重新构建。
- 本地开发通常用 `link:` 安装：

```bash
dsh plugin --profile <profile> add /path/to/dsh-markdown-enhanced-preview
```

改完客户端代码并执行 `npm run build` 后刷新页面。若 linked 插件没有更新，可暂时禁用再启用该插件行。移动插件目录前要先用插件管理器移除，再用新路径重新添加；直接移动目录会留下失效的 `link:`。

## 代码地图

```
src/index.ts                  Host 半：插件身份 + 同源 Mermaid 兜底路由
src/client/index.tsx          注册 documentPreviews、正文与工具栏
src/client/DocumentBody.tsx   frontmatter / 引擎切换 / 目录 / 灯箱 / 点击处理
src/client/DocumentActions.tsx 工具栏基础渲染器切换
src/client/DshEngine.tsx      宿主 MarkdownText + renderCode 委托
src/client/MarkstreamEngine.tsx / vueHost.ts  markstream-vue 的 React 桥接
src/client/MermaidBlock.tsx / PlantUmlBlock.tsx  图表 fence 渲染
src/client/mermaidRuntime.ts  共享 Mermaid 运行时加载（含本插件同源兜底）
src/client/plantumlSource.ts  PlantUML 字体注入
src/client/primitives.ts      运行时读取宿主 Markdown 导出
src/client/frontmatter.ts / frontmatterFields.ts / frontmatterView.tsx
src/client/textTransform.ts   citation 链接化、本地图片重写
src/client/markdownImageUrl.ts /api/file 本地图片 URL 解析
src/client/ThemePicker.tsx    主题选择器弹层
src/client/themePreferences.ts 亮/暗主题偏好与临时预览
src/client/themes/            32 套主题数据、作用域 CSS 生成
src/client/locales.ts / styles.ts / preferences.ts / theme.ts / types.ts
scripts/test.mjs              用 esbuild 打包测试后运行 node --test
scripts/check.mjs             仓库与 npm 包预检
scripts/publish-npm.sh        发布到公共 npm 并校验产物
test/                         纯逻辑单元测试
docs/DETAIL*.md / preview.svg 插件详情页（单图）与预览图
locale/                       插件标题、描述、详情页声明
.github/workflows/ci.yml      CI 预检
```

## 与 DSH 的接口边界

- 注册 `documentPreviews` 元数据，并在 keyed slot `sidebar.right.tab.document`（正文）与 `sidebar.right.tab.document.action`（工具栏）注册同一 renderer id。
- 正文接收宿主传入的 `content`、`resourceAddress`、`useResource`；文件读取、分页、刷新、tab 与滚动容器由宿主文档预览负责。
- 宿主 Markdown 能力通过 `dsh.client.inject` 声明，并在运行时从页面模块表读取 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownText`、`MarkdownDelegateProvider`、`FenceCodeBlock`、`FenceMathBlock`。不要静态 import 宿主 Client 包，也不要复制一份 React。
- 主题选择器优先复用宿主 primitives 的 `MenuSurface` 与 `SegmentedControl`；使用时必须提供稳定的 `id` 并正确关联 tab / tabpanel，其它环境使用内置降级控件。主题 CSS 必须限定在 `.mep-document[data-mep-root][data-mep-theme]` 作用域内，不污染宿主界面。
- 主题 CSS 只负责颜色、背景、边框与间距；不要覆盖宿主字体、字号、字重或行高，确保 DSH 的内容字号设置生效。需要排版主题时单独设计、补充对比度与缩放验收并更新文档。
- Host 半在 `webServer` 可用时注册精确路由 `/dsh-markdown-enhanced-preview/vendor/mermaid.js`，只接受 GET/HEAD，并通过 effect 随插件卸载清理。客户端优先复用 `window.mermaid` 或 `/nebula-mermaid/vendor/mermaid.js`，最后才请求本插件路由；路由改动需同步客户端 URL 常量并保留 `apply()` 测试。运行时文件从 `mermaid/dist/mermaid.min.js` 读取，不要打进 `lib/client.js`。
- 图标、详情页、locale 的约束见[文档规范](#文档规范)；`npm run check` 会检查其中可机械验证的部分。

## 测试与人工验收

### 自动化

- 测试位于 `test/*.test.ts`，使用 `node:test`；`scripts/test.mjs` 用 esbuild 打包后运行。
- 纯逻辑改动必须补回归测试，尤其是 frontmatter 拆分、引用来源提取、citation 链接化、本地图片 URL、PlantUML 字体注入等模块。
- 主题数据与 `buildThemeCss` 的改动需要验证全部主题的色板值、唯一 id、作用域 CSS 与偏好优先级。
- Host 路由改动需要覆盖 GET/HEAD、gzip、ETag/304、405，以及 `apply()` 对 `webServer` 的注入注册与清理。
- `npm run check` 还会验证：清单字段与导出文件、`cordis.patch.yml` 行、locale 元数据与详情页、README 相对文件链接、图标/图片限制、构建产物标记，以及 `npm pack` 的实际文件列表。

### 手工界面验收（发版前）

在真实 DSH Web 中至少检查：

- 打开 `.md` / `.markdown` 文件时默认查看器是 **Markdown（增强）**，内置 Markdown 仍可切换；
- Mermaid、PlantUML 正常渲染；缺失运行时/代理时显示源码与可理解的错误；
- 未安装 Mermaid 插件时能通过本插件同源兜底加载 Mermaid；安装了 Mermaid 插件时优先使用其运行时；全部不可用时保留源码并显示原因；
- 标题目录在初始渲染、流式更新和切换基础渲染器后都能跳转到正确标题，并随正文滚动高亮当前章节、层级高于粘性代码块头；打开时自动定位并聚焦当前项，支持方向键/`Home`/`End`、`Esc` 和点击外部关闭；
- 正文中手写的 `#` 锚点链接（含中文标题、URL 编码和连字符标题）在 DSH / markstream 两种渲染器下都能滚动到对应标题，外部链接不受影响；
- Citation 来源来自 frontmatter 与文末引用章节，缺失来源时有提示；
- 图片灯箱可用，`Esc` 可关闭并恢复焦点；
- 主题选择器可用：调色盘打开、亮/暗分别保存、悬停/聚焦临时预览、方向键切换、选择与 `Esc` 后焦点回到调色盘按钮；缺少宿主 `MenuSurface` / `SegmentedControl` 时降级控件可用；
- Frontmatter 的 `1.0`、大整数、列表与非法 YAML 的显示符合预期；
- DSH 渲染与 markstream 两种模式、明暗主题都正常；修改宿主内容字号后，markstream 的正文、标题与代码字体排版也应随之变化；宿主接口不可用/抛错时回退可用。

记录验证所用 DSH 版本、Node 版本与未覆盖的场景。

## 提交、Issue 与 PR

- 提交信息使用 Conventional Commits，标题用中文，动词开头、不超过 50 字，例如：

```text
fix: 修正 YAML 多行引用来源拆分
docs: 更新安装与兼容性说明
release: 发布 dsh-markdown-enhanced-preview 0.1.3
```

正文说明为什么改、根因是什么、怎么验证的。技术名词、路径、报错原文保持原样。

- 一个 PR 只做一件事；不要顺手改写无关代码或别人的条目标识。代码改动同时更新测试与文档。
- 用户可见变更先记到 `CHANGELOG.md` 的 `[Unreleased]`；发版 PR 再整理为版本条目。
- Bug issue 请附：DSH 版本、插件版本、浏览器与主题、最小 Markdown 示例、复现步骤、期望/实际结果、控制台或错误提示。不要贴 token 或含敏感信息的文档正文。

## DSH 兼容性更新

- 当前 `engines.dsh` 为 `>=0.2.0-rc.1 <0.5.0-0`；已在 DSH 0.2.0-rc.1、0.2.2-rc.5、0.2.3-alpha.4、0.2.3、0.3.0-rc.4 与 0.4.0-rc.1 上验证装载与客户端插件注册（0.4.0-rc.1 上还验证了 DSH 渲染与 Mermaid 渲染）。DSH 0.1.x 不在支持范围；0.5+ 未验证，manifest 暂不接受。
- 规则：DSH 使用 `semver.satisfies(runtimeVersion, range, { includePrerelease: true })` 检查 `engines.dsh`；下界必须是实际验证过的版本并保留预发布后缀，上界用 `<0.5.0-0` 排除下一 minor 的预发布版本。
- 兼容降级：DSH 0.2.0 / 0.2.1 没有 `MarkdownDelegateProvider.renderCode`，DSH 0.2.1 及更早的 `FenceCodeBlock` / `FenceMathBlock` 也不可用；`primitives.ts` 会把 DSH 引擎标记为不可用并回退 markstream-vue。DSH 0.2.2 起完整支持。
- 升级 DSH 或怀疑宿主 API 变化时：
  1. 用 `cordis_inspect` 的 `Runtime.getVersion` 读取运行版本；若不可用，按 `dsh-doc` 的定位文档确认版本。
  2. 查看 Client `Slots` 的 `sidebar.right.tab.document` 与 `sidebar.right.tab.document.action`，确认本插件 slot 仍 active，且 key 正确。
  3. 检查宿主 `dsh-client-ui-primitives` 的 Markdown 导出是否仍在；若变化，更新 `primitives.ts` 的读取与降级逻辑。
  4. 执行 `npm run check` 和手工界面验收；再更新 `engines.dsh`、README 兼容性表与 CHANGELOG。
- 新版本尚未验证前不要把 manifest 放宽到 0.5 或更高的主版本；新增 0.2.x / 0.3.x / 0.4.x 小版本时，应先在隔离的 `DSH_HOME` 中安装本地包并验证 boot graph 与客户端插件注册。

## 版本、发布与 GitHub 维护

### 版本号

- 遵循 Semantic Versioning。当前处于 `0.x`：修复与文档用 patch，功能用 minor；不兼容改动提升 minor 并在 CHANGELOG 说明。
- 一次发版只改一个版本号；`package.json`、`package-lock.json`（根与 `packages[""]`）和 `CHANGELOG.md` 必须一致。`npm run check` 会校验前两者与当前版本的 CHANGELOG 条目。

### 发布步骤

1. 更新 `CHANGELOG.md`，确认 `npm run check` 全部通过。
2. 提升版本号（可手改或用 `npm version X.Y.Z --no-git-tag-version`），提交 `release: 发布 dsh-markdown-enhanced-preview X.Y.Z`。
3. 创建带注释 tag `vX.Y.Z`，推送 `main` 与 tag。发布后不要移动该 tag。
4. 在已登录的 npm 环境运行：

```bash
./scripts/publish-npm.sh --dry-run   # 演练：预检 + 打包 + dry-run publish
./scripts/publish-npm.sh             # 正式发布
NPM_OTP=123456 ./scripts/publish-npm.sh   # 账号要求 2FA 时传入一次性验证码
```

脚本固定使用公共 `https://registry.npmjs.org`，把缓存放在工作区内；会检查维护者身份、运行 `npm run check`、打包、发布，并按版本号轮询 registry 与 tarball 的 sha256。新版本可能先进入异步校验；新包首次发布还会出现 `0.0.0-stage` 占位版本，不要 `unpublish`。脚本检测到 processing 提示后最多等待 20 分钟。

5. 用 `npm view dsh-markdown-enhanced-preview@<version> version --registry https://registry.npmjs.org` 再次确认。
6. 在 GitHub 创建对应 Release，标题用 `vX.Y.Z`，附上 npm 版本对应的 tarball，并确认它是 Latest。

### 凭证与供应链

- 不要提交任何 npm token；发布脚本只读取用户已有的 npm 登录配置，不在仓库内保存凭据。
- 使用带发布权限的 Granular Access Token 时注意过期时间；优先配置 npm trusted publishing（GitHub Actions OIDC）替代长期 token。
- npm 已宣布 2027-02-28 起停止用 bypass-2FA GAT 直接发布；届时改用交互式 2FA 或 trusted publishing。
- 不要把 token 写入 README、issue、PR 或日志。

## 依赖与安全

- 添加依赖前确认必要性；运行时依赖尽量精简。依赖变更后重新构建并运行 `npm run check`，检查 `npm pack` 体积。
- 用 `npm audit --omit=dev` 检查生产依赖；当前基线应无 high/critical 问题。依赖升级（包括 KaTeX 等 major 变更）需单独验证并记录在 CHANGELOG。
- `mermaid` 仅用于 Host 同源兜底路由，不打入 `lib/client.js`；升级后需确认 `dist/mermaid.min.js` 存在、客户端能取得全局 `mermaid`，并跑路由测试。与其它 Mermaid 插件共存时注意不同 major 版本通过 `window.mermaid` 全局复用的兼容性。
- 图表运行时只使用同源资源；不要改成 CDN 或未经审查的远程地址。失败必须保留源码并显示原因。
- 不要记录用户文档内容、URL 参数或其他敏感信息；安全问题的报告请直接联系维护者，不要公开贴凭据。

## 文档规范

- `README.md` 面向用户，保持安装、使用、兼容性、限制与排障的准确性；实现和发版细节放在本文件。
- npm 页面能看到的链接使用绝对 URL（GitHub 文件或包页面），避免相对路径在 npm 上失效；预览图使用仓库 raw URL。
- `locale/en.json` 与 `locale/zh.json` 都提供 `meta.title`、`meta.description`；`meta.detail` 指向 `docs/` 下的 Markdown。
- `docs/DETAIL.md` / `docs/DETAIL.en.md` 各恰好一行 Markdown 图片，图片与文档放在同一目录，alt 文本要描述实际内容。详情图、图标和文案改动后检查中英文详情页。
- 图标必须自包含、可辨认可，SVG 不包含脚本、事件属性、`<style>`、动画、`<image>` 或 `foreignObject`；详情图不超过 5 MiB，图标不超过 256 KiB。
- 主题色板或主题文件若来自第三方应用或主题集合，必须注明来源、许可证与归属；无法确认再分发许可的主题不得合入。
- 公开文档不要写内网 registry、内部主机名、个人绝对路径或本机环境说明。

## 插件市场条目维护

- 条目位于 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 的 `data/plugins/unknown3310v0__dsh-markdown-enhanced-preview.yml`；当前分类为 `docs`。
- 只添加或修改这一个条目文件，不要手工编辑由脚本生成的 README；本地可用上游仓库的 `npm ci && node scripts/generate-readme.mjs` 做校验（不要把无关生成改动带进 PR）。
- 收录条件：仓库创建满 1 天、仓库 topic 含 `dsh-plugin`、可通过 `dsh plugin add` 安装、具有 `dsh.bundle` 清单；`description.en` 单行且以句号结尾。
- 只有插件职责、分类或入口变化时才更新条目；不要修改其他插件的条目或公共生成文件。
- 提交前确认最新 npm 版本可安装、仓库 README 与详情页已更新，PR 标题和正文保持简短准确。

## 后续更新检查清单

- [ ] 改动有测试或明确的人工验收记录
- [ ] `npm run check` 全绿（本地与 CI）
- [ ] `CHANGELOG.md` 已更新
- [ ] `README.md`、`docs/`、`locale/` 与实现一致
- [ ] `package.json` 与 `package-lock.json` 版本一致，tag 为 `vX.Y.Z`
- [ ] npm registry 版本与 tarball sha256 已校验
- [ ] GitHub Release 与 tag 对应，且 Latest 指向正确版本
- [ ] 市场条目只在需要时更新，且只改动自己的条目
- [ ] 没有提交凭据、内网地址或本机路径
