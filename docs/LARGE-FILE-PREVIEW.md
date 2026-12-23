# 大文件 Markdown 预览卡顿：瓶颈分析与优化方案

> 适用对象：DSH Web 右侧栏、`dsh-markdown-enhanced-preview` 0.5.0、DSH `0.3.0-rc.4`。
>
> 分析范围：插件持有的渲染链路与宿主 Markdown 文本预览的公开实现。本文是代码级分析与实施方案，不包含 DSH 图形界面内的浏览器基准数据；第 6 节提供的样例用于补齐这一层测量。
>
> 一句话结论：**大文件卡顿的主要成本不是 Markdown 正则，而是“整份文档最终被解析并挂成 DOM”**。目录扫描与滚动测量、重型图表/公式/代码同时启动又进一步抬高主线程峰值。真正稳定的方案是把文档改成按块/按节窗口化；在此之前，优先给重型块做可视区门控、把目录与滚动高亮从全量 DOM 测量中解耦，并为大文件提供明确标注的虚拟化加速路径。

## 1. 结论先行

按收益/成本排序：

1. **P0：重型块的延迟挂载**。Mermaid、PlantUML、代码高亮、数学块只在接近视口时启动；不可见时继续显示可搜索的纯文本占位。当前所有 `mermaid` 块在挂载时立即调用 `mermaid.render`，没有并发上限、可视区判断或缓存。
2. **P0：目录与滚动高亮降复杂度**。当前 `MutationObserver` 监听整棵内容树的 `characterData` 并反复全量收集标题；滚动时每个动画帧对所有标题逐个读取 `getBoundingClientRect()`。改为事件合并、仅在必要时收集标题、对有序标题做二分查找或 `IntersectionObserver`，并虚拟化长目录面板。
3. **P0/P1：大文件明确走虚拟化路径**。DSH 默认引擎没有窗口化：流式阶段只会让解析增量，最终仍会全量解析并渲染全部块。markstream-vue 默认已带节点虚拟窗口（`nodeVirtual: "auto"`、`maxLiveNodes: 220`），应把它作为大文件加速路径，显式锁定关键参数、传入宿主滚动容器，并在界面上标明当前处于大文件模式。
4. **P1：真正的文档窗口化**。保留稳定的块/节索引，只挂载可视区及前后缓冲，滚动时回收不可见块。markstream 路线可以用节点虚拟化；DSH 宿主引擎要获得同等效果，需要宿主提供预解析节点或窗口接口，或由插件把大文件切换到自己的虚拟化渲染层。
5. **P1：预处理增量化**。当前每次文本变化都对全文跑多遍字符串变换，并同时计算 DSH 与 markstream 两份结果；页数越多，重复工作按文档尺寸累积。
6. **P2：把解析、图表与公式移出主线程或做缓存/背压**。虚拟化仍然必须做，worker 只能缩短主线程上的解析与重计算时间。

只做 `memo`、压缩 CSS 或降低滚动事件频率，不会消除首屏的全量解析和 DOM 建立成本；单独开启 `content-visibility` 也只是避免离屏布局/绘制，不能替代窗口化。

## 2. 当前链路与性能证据

### 2.1 宿主如何把文本送进来

- 插件注册的加载模式是 `loading: 'text-pages'`，见 [src/client/index.tsx](../src/client/index.tsx)。宿主的文本预览按行分页读取，文件行数多时会多次回包并把已加载页拼成一个不断增长的 `content.text`。
- DSH `0.3.0-rc.4` 的 `workspaceFiles` 文本读取页大小默认且最多为 `5000` 行。超过该行数的文件才会触发多页追加；行数未超时，整个文件一次到达。
- `eof` 为真之前，插件把内容视为流式。**流式路径只优化“解析尾部”**，并不减少最终 DOM 的规模。
- 宿主已经把 `text` 作为完整字符串传入，插件没有自己的文档分块或滚动容器；滚动容器由宿主的 `[data-textpreview-body]` 提供。

### 2.2 插件的整文预处理

[DocumentBody.tsx](../src/client/DocumentBody.tsx) 在每次 `text` 变化时同步执行：

1. `splitFrontmatter(text)` 切分 frontmatter；
2. `extractCitationSources(text, frontmatter)` 解析 YAML 来源并扫描全文；
3. `applyCitationLinks(body, …)` 逐行、逐行内代码段替换 `[citation:N]`；
4. `rewriteLocalImages(transformed, …)` 和 `rewriteDshAnchorLinks(transformed)` **两种引擎的文本都计算**，之后即使只挂载一个引擎，另一份结果也已经被创建。

这些函数都会遍历整篇文本并生成新字符串，见 [src/client/textTransform.ts](../src/client/textTransform.ts) 和 [src/client/frontmatter.ts](../src/client/frontmatter.ts)。每到达一页就重跑一次，因此总体上会重复扫描已经处理过的前缀；在大量小页的情况下，累计成本随页数平方增长。此外，frontmatter 里的 YAML 也会在每页重复解析。

本机 Node 24 上，用下面这个 2,004,258 字节样例单独测量当前 `DocumentBody` 的预处理组合（不包含 Markdown 解析、React/Vue 渲染与浏览器布局），7 次的中位数为 **72.0 ms**，最小 53.2 ms，最大 113.0 ms。这个数字说明预处理值得优化，但远小于“最终全量渲染”通常带来的成本；所以它排在重型块门控与窗口化之后，而不是唯一主因。

### 2.3 DSH 引擎：没有最终窗口化

[src/client/DshEngine.tsx](../src/client/DshEngine.tsx) 把文本交给宿主的 `MarkdownText`：

- 流式时，宿主 `MarkdownText` 会用增量解析器冻结已完成块，只重新解析尾部；但冻结的块仍然作为 React 元素被渲染并保留在树中。
- `eof` 到达后，`streaming` 变为 `false`，宿主改走一次完整解析（`parseGfmWithMath`）并为所有顶层块创建元素，**没有只渲染可视区的机制**。
- 因此，一个 1–2 MB、上万行且含大量表格/代码/公式的文件，最终仍会产生规模很大的 DOM。打开时的卡顿、滚动时的掉帧、`eof` 到达时的二次卡顿都由此放大。

### 2.4 markstream 引擎：已有虚拟窗口，但配置没有完全利用

[src/client/vueHost.ts](../src/client/vueHost.ts) 传给 markstream-vue 的配置是：

- `mode: 'docs'`、`batchRendering: false`、`fade: false`；
- `renderCodeBlocksAsPre: false`；
- 没有显式配置 `nodeVirtual`、`maxLiveNodes`、`deferNodesUntilVisible`、`viewportPriority` 或 `virtualScroll`。

在项目安装的 markstream-vue 2.0.38 中，节点虚拟化默认值是 `nodeVirtual: 'auto'`、`maxLiveNodes: 220`，所以它**并非完全没有窗口化**；但行为依赖版本默认值，且没有把宿主滚动容器显式交给虚拟化逻辑。就当前代码而言，markstream 是大文件场景最现实的止血路径，但仍需显式锁定参数并补测宿主滚动容器下的窗口行为。

### 2.5 渲染之后的持续成本

- **全文标题观察器**：[DocumentBody.tsx](../src/client/DocumentBody.tsx) 用 `MutationObserver` 监听 `root` 的 `childList`、`subtree`、`characterData`，每次回调都对整棵树执行 `querySelectorAll('h1,h2,h3,h4,h5,h6')`。面板内任何字符或节点变化（代码高亮、Mermaid SVG 注入、KaTeX 排版）都会触发一次全量收集。它只在标题数组不同的时候才 `setState`，但“收集 + 重建数组 + 比较”的成本仍随标题数量线性增长。
- **逐标题滚动测量**：同一个文件在滚动时，每个动画帧对全部标题调用 `getBoundingClientRect()`。有 1,000 个标题时，这就是每帧约 1,000 次布局读取；虽然有 `rAF` 合并，但单帧工作量仍与标题数成正比。
- **目录面板全量渲染**：目录打开时直接 `headings.map(...)` 渲染全部条目，没有窗口化。
- **重型块无门控**：[MermaidBlock.tsx](../src/client/MermaidBlock.tsx) 的每个实例在 `useEffect` 中立即加载运行时并调用 `mermaid.render`，没有可视区判断、并发上限或按源码/主题的 SVG 缓存。PlantUML 也按挂载即请求。DSH 代码块在每个 fence 挂载时交给宿主的 `FenceCodeBlock`；行数多、块数多时会叠加。
- **样式没有离屏跳过**：当前插件样式没有对正文顶层块设置 `content-visibility`；整个内容树都在参与布局。
- **状态驱动的重渲染**：目录开关、当前标题、toast、灯箱等 React 状态都在 `DocumentBody` 层；虽然 `MarkdownText` 是 `memo` 的，引擎组件本身并未完全隔离。这不是主要成本，但会放大上面的全文扫描。

### 2.6 证据速查

| 环节 | 代码位置 | 当前行为 | 大文件下的后果 |
| --- | --- | --- | --- |
| 分页读取 | 插件 `loading: 'text-pages'`；宿主文本页 | 每页最多 5,000 行，逐页追加 | 大文件可能先看到半成品，页数多时反复重算 |
| 文本预处理 | [DocumentBody.tsx](../src/client/DocumentBody.tsx) | 每页对全文跑多遍变换，且两种引擎文本都算 | 重复扫描、字符串复制与 YAML 重复解析 |
| DSH 解析/渲染 | [DshEngine.tsx](../src/client/DshEngine.tsx) + 宿主 `MarkdownText` | 流式增量冻结；`eof` 后全量解析并渲染全部块 | 首屏、末尾到达和滚动均受全量 DOM 影响 |
| markstream 解析/渲染 | [vueHost.ts](../src/client/vueHost.ts) | docs 模式；默认节点虚拟窗口 220；未显式接宿主滚动容器 | 有虚拟化基础，但配置和宿主容器适配未锁定 |
| 标题同步 | [DocumentBody.tsx](../src/client/DocumentBody.tsx) | 全文 MutationObserver（含 `characterData`）全量查询标题 | 异步渲染期间持续占用主线程 |
| 当前标题 | [DocumentBody.tsx](../src/client/DocumentBody.tsx) | 每帧对全部标题读取矩形 | 标题多时滚动掉帧 |
| 目录面板 | [DocumentBody.tsx](../src/client/DocumentBody.tsx) | 一次渲染全部条目 | 大目录打开卡顿 |
| 图表 | [MermaidBlock.tsx](../src/client/MermaidBlock.tsx) | 每个图表挂载即渲染；无缓存/并发上限 | 多个图表同时抢占主线程 |
| 代码/公式 | [DshEngine.tsx](../src/client/DshEngine.tsx) | fence 挂载即交给宿主块 | 高亮与排版成本随块数线性叠加 |

## 3. 卡顿症状与优先动作

| 用户看到的现象 | 最可能的机制 | 先验证什么 | 首选动作 |
| --- | --- | --- | --- |
| 打开文件后长时间白屏或转圈 | 首屏在等同步预处理 + 全量/大页解析 + 全量 DOM | Performance 面板中 scripting 与 parse/recalculate style 的长任务 | 大文件走虚拟化路径；首屏门控重型块 |
| 滚到底部自动加载更多时整体一震 | 新页到达后整棵内容树重渲染，且重复预处理 | 页到达前后的 React commit 与长任务 | 合并分页更新；增量预处理；窗口化 |
| 滚动时掉帧，越往后越明显 | 每个动画帧所有标题 `getBoundingClientRect()`；大 DOM 布局/绘制 | 单帧脚本时间与标题数量 | 二分查找/IntersectionObserver；目录面板虚拟化 |
| 打开目录很慢 | 一次性挂载全部目录项 | 目录项数量与打开耗时 | 虚拟滚动目录；小目录保持现状 |
| 打开后持续闪烁/卡几秒 | 多个 Mermaid、PlantUML、KaTeX、代码块同时启动 | 图表数量、SVG 生成与高亮长任务 | 可视区门控、并发上限、缓存 |
| 切换主题或渲染器卡顿 | 整棵内容树重建；主题 CSS 变更触发重算 | 引擎切换前后 commit 与 layout | 大文件模式限制重建范围；保留滚动锚点 |
| 滚动条长度跳变 | 图片/图表/公式异步改变高度，或虚拟高度估算偏差 | 估算高度与实际高度差 | 稳定键、测量缓存、宽度/主题维度失效策略 |
| 浏览器内存持续上涨 | 多份全文、整棵 DOM、SVG 与 KaTeX 节点累积 | `performance.memory`、DOM 节点数、分离节点 | 窗口化、缓存上限、释放未挂载内容 |

## 4. 优化方案

### 4.1 P0：一到三天内可验证的改动

#### A. 重型块按视口延迟增强，同时保留可搜索的纯文本

目标：不减少源内容、不破坏 Ctrl+F，但不要在首屏就启动全部图表与高亮。

做法：

- 为 Mermaid、PlantUML、宿主 `FenceCodeBlock`、数学 fence 增加一个“离屏时先渲染轻量占位”的包装。
- 占位符直接显示源码的纯文本形式（`<pre><code>{code}</code></pre>` 或图表源码），这样浏览器查找、复制和屏幕阅读器仍能找到内容；进入视口前后再升级为高亮/图形/公式。
- 使用 `IntersectionObserver`，`root` 指向宿主的 `[data-textpreview-body]`，`rootMargin` 从 `600px` 起步；升级后保持挂载，避免来回销毁导致滚动抖动。
- 在 `renderCode` 里区分“普通代码”和“mermaid/plantuml/math”。Mermaid 与 PlantUML 最容易受益；普通代码块可以先从大文件模式开始。
- 给 Mermaid SVG 加一个按 `hash(code + theme + mermaidVersion)` 的缓存，并限制同时渲染数（如 2 个）与队列长度。

示意（不是可直接粘贴的完整组件）：

```tsx
const visible = useNearViewport(wrapperRef, { root: scroller, rootMargin: '600px' })
if (!visible) return <pre className="mep-lazy-source"><code>{code}</code></pre>
return <FenceCodeBlock lang={lang} code={code} ... />
```

**注意**：不要用空骨架替代源码。空骨架会让未进入视口的正文从查找、复制和辅助技术中消失；大文件模式必须提供“渲染全部内容”的退出路径。

#### B. 目录与滚动高亮：从“全量 DOM 测量”变成“有序查找 + 事件合并”

1. **去掉不必要的全文观察**：`MutationObserver` 只在 `childList` 变化时重扫，去掉 `characterData: true`；用 `requestAnimationFrame` 合并同一帧内多次回调。如果流式期间需要随文字更新标题，可以在 `text` 版本变化后的布局 effect 里单独处理标题文本，而不是监听整棵子树的所有字符。
2. **滚动定位改为二分查找**：标题在普通文档流中有序；可以先取滚动容器矩形，再对标题数组二分查找“最后一个 `top <= 100` 的标题”，把每帧 O(H) 次矩形读取降到 O(log H) 次。到达底部时再用最后几个标题兜底。
3. **异步内容引起的位置变化**：在图片加载、图表完成、字体切换或主题切换后失效高度/位置缓存；否则二分查找会使用过期位置，或直接在每次查询时取实时矩形（本方案的默认）。
4. **目录面板虚拟化**：目录项超过阈值（例如 200 项）时只渲染可见窗口；保留现有键盘 `ArrowUp`/`ArrowDown`/`Home`/`End` 语义与当前项定位。

二分查找的示意：

```ts
function activeHeadingIndex(
  scroller: HTMLElement,
  headings: readonly HTMLElement[],
  threshold: number,
): number {
  const scrollerTop = scroller.getBoundingClientRect().top
  let low = 0
  let high = headings.length - 1
  let active = 0
  while (low <= high) {
    const middle = (low + high) >> 1
    const top = headings[middle]!.getBoundingClientRect().top - scrollerTop
    if (top <= threshold) {
      active = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return active
}
```

窗口化、部分卸载的文档不能直接使用这个做法，需要改为基于全局块索引/测量高度的查找；见 4.2。

#### C. 只计算当前引擎需要的文本，并把可复用结果缓存起来

- 先判断 `effectiveEngine`：DSH 模式下不提前生成 `markstreamText`；markstream 回退时再按需生成，或让回退组件自己完成图片路径重写。
- 快速跳过：文本里没有 `[citation:`、`![`、相同文档锚点等标记时，不进入对应的全文扫描。注意保持与现有正则相同的边界（fence、行内代码、参考式定义），不要为了快而扩大改写的匹配范围。
- frontmatter 与来源：frontmatter 的结束标记在文件开头附近；一旦闭合并解析出来，后续分页不应重新解析 YAML。只有末尾“参考资料”扫描需要处理新追加的尾部。
- 如果仍出现多页高频更新，再把按行变换升级为按块增量：已闭合的块缓存结果，只重算尾部未闭合的 fence/段落。fence 未闭合时不能把结果当作最终文本。

预处理目前在 2.0 MB 样例上约 72 ms/次；它本身不是全部卡顿，但会与 DOM 渲染叠加。先做“避免双份计算 + 跳过无需处理的分支”，再考虑复杂的增量缓存。

#### D. 大文件模式与清晰的引擎选择

不要只按文件字节数判断：同样 1 MB，一个超长段落、一个 900 行代码块和 300 个 Mermaid 图的成本完全不同。可以按廉价估算分档：

- 行数（以及页数）、体积；
- 标题数；
- fence 数量与被识别为 mermaid/plantuml/math 的数量；
- 表格行数；
- 是否出现超长单行（例如任意一行超过 20,000 字符）。

超过阈值时显示明确的“大文件加速”状态，并让用户一键切换/退出；**不要悄悄改变引擎或静默截断**。引擎偏好是全局的，自动切换会改变代码高亮、引用与脚注细节，必须有可见提示和回退入口。

推荐的大文件路径：

- 优先使用 markstream 的节点虚拟窗口（当前默认已具备），并在大文件模式显式设置：
  - `nodeVirtual: 'auto'`（或实测后选择显式布尔值）；
  - `maxLiveNodes` 在 120–220 之间试验，记录滚动流畅度与内存；
  - 若该版本支持，开启 `deferNodesUntilVisible`、`viewportPriority`，并传入宿主滚动容器作为 `virtualScroll.scrollRoot`；
  - `renderCodeBlocksAsPre: true`、`fade: false`，并确保代码块不会回落到更重的运行时；在当前未打包 `stream-diffs` 的版本中这项收益可能有限，但可避免未来版本引入更重路径。
- 保留 DSH 默认渲染作为普通文档默认；如果产品要求大文件也必须保持 DSH 外观，就不自动切换，而是显示切换建议。

#### E. 合并快速连续的分页更新

大文件页面到达时，可能连续触发多次 `text` 更新。可以只在大文件模式下把多个更新合并到下一帧或一个 50–100 ms 的窗口内，用最新的完整文本渲染一次，并确保最后一定 flush。不要丢掉最终页，也不要在合并期间让 `eof` 状态失真。这个改动与窗口化正交，能直接减少重复的全量预处理与大 tree reconciliation。

### 4.2 P1：结构性窗口化（解决根因）

#### 架构

把“文档源”与“当前挂载的视图”分开：

1. **DocumentSourceIndex**：一次（或在空闲时）构建 frontmatter、引用来源、标题索引、顶层块列表、参考式链接与脚注定义，以及每块的源偏移/稳定 key。
2. **BlockWindow**：维护可视区、前后 overscan 和每块已测量/估算高度；滚动时只改变挂载区间，空白区用 spacer 撑起滚动高度。
3. **BlockRenderer**：每个可见块交给对应引擎渲染；对 DSH 引擎需要宿主的节点级或分节渲染能力，markstream 可直接使用已解析节点。
4. **Outline/Search**：目录与查找从索引读取，不依赖未挂载 DOM。

关键约束：

- **文档级引用不能断**：参考式链接、脚注、`\gdef` 宏、图表编号、citation 编号都需要全局解析后，按块按需注入。不能简单把文本按标题切开后各交给一个 `MarkdownText`，否则脚注编号可能重置、跨节引用会失效。
- **标题锚点稳定**：标题 id 或点击映射必须与全局索引一致；不能依赖“当前窗口里恰好挂载了哪个标题”。
- **高度测量**：图片、Mermaid、KaTeX、字体加载、主题切换、窗口宽度变化都会改变块高度。以 `contentHash + widthBucket + theme/font revision` 为 measurement key，高度变化时修正 spacer，并保持当前阅读位置不跳。
- **查找/复制/打印**：虚拟化后浏览器原生 Ctrl+F 只能找到已挂载节点。需要自定义查找（对源或索引搜索并跳转到块）、复制全文与打印/导出的全量渲染路径；否则这是明显的功能倒退。

#### 两条落地路线

**路线 A（推荐，插件可独立完成大部分）：大文件使用 markstream 节点虚拟化。**

- 用 markstream 的解析器预解析为节点，交给 `MarkdownRender` 的节点模式；不再把全文作为 `content` 让渲染器重复解析。
- 使用其 `nodeVirtual` / `maxLiveNodes`，必要时通过 `virtualScroll` 接入宿主的真实滚动容器。
- 解析如果能在 worker 中完成，则把节点 JSON 传回主线程；即使解析在 worker，React/Vue 挂载仍在主线程，窗口化依然必要。

**路线 B（保留 DSH 引擎的长期方案）：向宿主申请节点/窗口接口。**

- 宿主 `MarkdownText` 目前只接受整段文本并自行解析；插件无法在不改宿主机理的情况下安全地只挂载其中一块。
- 宿主可提供“接收已解析节点”或“接收块范围 + 全局定义”的入口，或者直接支持 Markdown 文档的窗口化模式。
- 在宿主支持之前，不要用“按 H2 硬切文本 + 多个 `MarkdownText`”作为默认实现；它可以作为明确标注的实验选项，但必须补全全局引用、脚注和锚点语义，并接受 Ctrl+F 受限的取舍。

#### Worker 与缓存的位置

- 解析和 AST 构建可以放 worker；若使用 markstream，可评估其 worker/解析导出是否可用，避免引入不稳定 API。
- Mermaid 可在 worker 中生成 SVG（若当前运行时支持），或至少在可视区门控后排队渲染；缓存以源码 + 主题 + 运行时版本为键。
- KaTeX 可以在 worker 中预渲染公式 HTML，再交给视图挂载；但要注意宏、错误处理和全局编号。
- 把 worker 当作“缩短主线程计算”的手段，不要用它替代窗口化。

#### 其它可叠加的样式优化

- 对大文件模式下的离屏顶层块谨慎使用 `content-visibility: auto` 与 `contain-intrinsic-size`。它能降低离屏布局和绘制成本，但要验证：
  - 锚点跳转、`scrollIntoView` 与滚动位置是否稳定；
  - 图片/图表加载后的高度是否引起跳变；
  - 选择、查找和焦点行为是否可接受。
- 大文件模式关闭不必要的过渡/动画；图片可评估 `loading="lazy"` 与 `decoding="async"`，但宿主图片元素不受插件完全控制，需要按实际 DOM 路径处理。

### 4.3 P2：持续优化与验证基础设施

- 增加大文件基准脚本：固定使用第 6 节样例，分别跑 DSH/markstream、亮/暗、宽/窄面板、冷/热打开，输出首屏、长任务、帧时间、DOM 节点数、内存和引擎切换耗时。
- 把这些数字纳入性能预算，至少对 PR 做趋势对比；不要让耗时的 UI 基准成为普通单测的必过门槛，可单独作为手动或夜间 job。
- 对图表/公式/高亮建立可清理的全局缓存，设条目数与字节上限；关闭标签页时释放。
- 评估按用户交互降级：连续滚动时暂停不可见块的增强，停止后恢复；这是背压，不是主要的根因修复。

## 5. 推荐实施顺序与验收

### 5.1 顺序

| 阶段 | 内容 | 依赖 | 风险 | 预期 |
| --- | --- | --- | --- | --- |
| 0 | 用样例建立基线（至少覆盖打开、滚到底、开目录、跳转、切换引擎） | 无 | 无 | 知道时间花在预处理、解析、渲染还是布局 |
| 1 | 重型块门控 + 目录/滚动查找改造 + 避免双份预处理 | 无 | 低到中，需测试查找/复制/目录 | 首屏与滚动峰值明显下降；不改变正文 |
| 2 | 大文件模式 + markstream 参数锁定 + 合并分页更新 | 阶段 1 的测量 | 中，涉及引擎语义与用户偏好 | 大文件有稳定可用的加速路径 |
| 3 | 虚拟化窗口（markstream 节点优先；DSH 需宿主接口） | 稳定块索引、全局定义解析 | 高，涉及查找/复制/脚注/锚点正确性 | 从根因上让渲染成本与整份文档大小解耦 |
| 4 | worker/缓存/背压与 CI 性能预算 | 阶段 3 的稳定接口 | 中 | 长任务更短、内存可控、可持续回归 |

### 5.2 建议的验收指标

以下数字是**初始预算建议，不是当前实测值**；应先用阶段 0 的基线校准，再写入项目的性能门槛。

| 指标 | 怎么测 | 初始预算（参考桌面设备） |
| --- | --- | --- |
| 首个正文可见时间 | 从首个文本页到达后到正文可读的时间点 | ≤ 1 s |
| 打开后的主线程长任务 | `PerformanceObserver('longtask')`、Chrome Performance | 最长 ≤ 200 ms，累计阻塞越低越好 |
| 滚动流畅度 | 代码采样 `rAF` 间隔 + 长任务 | 常规区 p95 ≤ 16.7 ms；重型压力区 p95 ≤ 33 ms，且无 >100 ms 的持续长任务 |
| 打开目录/点击跳转 | `performance.measure` + 用户感知 | 操作响应 ≤ 100 ms |
| 切换引擎/主题 | 从点击到新内容稳定 | 不触发整份文档的二次长时间阻塞；保留滚动位置 |
| 内存稳定性 | 反复打开/关闭 3 次后的堆与节点数 | 无持续增长；关闭后释放大块缓存 |
| 语义回归 | 标题、锚点、citation、脚注、图片路径、代码复制 | 与现版本一致；已知差异必须有说明 |
| 大文件运行模式 | 打开文档查看状态标识 | 用户能看到当前模式，并可退出/切换 |

## 6. 压测样例：`large-markdown-preview.md`

样例位置：[test/fixtures/large-markdown-preview.md](../test/fixtures/large-markdown-preview.md)（约 1.91 MiB）。生成脚本：[scripts/generate-large-md.mjs](../scripts/generate-large-md.mjs)。

### 6.1 规模与结构

| 项目 | 数值 |
| --- | --- |
| 文件大小 | 2,004,258 字节（1.91 MiB） |
| 行数 | 27,348 |
| 标题数 | 1,088 |
| 顶层节点数（markstream 解析器） | 5,104 |
| 常规章节 | 140 |
| 密集标题小节 | 120（另含 H4） |
| 表格 | 424（其中宽表 420 行 × 8 列，超宽表 80 行 × 24 列） |
| 代码块 | 446（其中 TypeScript 长块 900 行，单行 JSON 约 24 KB） |
| 独立公式块 | 660（240 个集中压测 + 常规章节） |
| Mermaid 图 | 24 |
| 图片引用 | 12（均指向本地 `docs/preview.svg`） |
| citation 标记 | 932（覆盖 1–12 号来源） |
| 脚注 | 2 |
| 超长段落 | 3 段合计约 90,000 字符 |
| 深层嵌套列表 | 5 组 × 24 层，另有 120 项任务列表 |

结构校验结果：代码围栏共 892 行且成对；`stream-markdown-parser` 能完整解析；12 个图片路径均存在；citation 编号全部落在 frontmatter 声明的 1–12 内；8 个文首跳转锚点均对应实际标题。

### 6.2 各压力区块的用途

| 区块 | 用途 |
| --- | --- |
| 压力测试 A：密集标题与长文档 | 放大标题数量、目录收集与滚动定位成本 |
| 压力测试 B：超大表格 | 观察单元格数量、宽表横向滚动与布局成本 |
| 压力测试 C：超长代码块 | 观察单块高亮、长行与不可分割大块 |
| 压力测试 D：公式密集区 | 观察行内/块公式排版与字体测量 |
| 压力测试 E：图表密集区 | 观察多个 Mermaid 同时渲染、并发与缓存 |
| 压力测试 F：长段落与超长链接 | 观察单一超长文本节点的断行和选择成本 |
| 压力测试 G：深层嵌套列表 | 观察递归块解析与缩进 |
| 压力测试 H：图片、引用与脚注 | 观察重复图片、citation 与脚注解析 |
| 140 个常规章节 | 提供正常文档的体量与内容分布，避免只有极端边界 |

### 6.3 复现与调整

```bash
node scripts/generate-large-md.mjs
```

可调参数（均可选）：

```bash
node scripts/generate-large-md.mjs \
  --chapters 80 \
  --dense-sections 60 \
  --table-rows 300 \
  --wide-table-rows 60 \
  --code-lines 500 \
  --formulas 120 \
  --diagrams 12 \
  --long-paragraph-chars 60000 \
  --out test/fixtures/large-markdown-preview.md
```

脚本使用固定种子，同一参数与脚本版本生成字节一致的文件。样例放在 `test/fixtures/`，不在 npm 包的 `files` 列表中；需要调试时可在仓库内直接打开。

注意事项：

- 文件中的图表依赖 DSH / 插件的 Mermaid 运行时；运行时缺失时会按插件既有逻辑降级为源码与错误提示，这不代表预览性能有问题。
- 图片使用相对路径 `../../docs/preview.svg`；移动样例文件后需要相应调整路径，或只把图片区当作本地图片测试。
- 合成内容中集中堆叠了边界区块，真实文档通常不会同时具备这么多重型节点；可用 `--diagrams 0`、`--formulas 0` 等方式拆开压测，定位是哪类内容主导了卡顿。

## 7. 风险、取舍与不建议的做法

1. **虚拟化与原生查找/复制冲突**：这是最大的产品取舍。只挂载可视窗口会让 Ctrl+F、跨区复制和打印找不到未挂载内容。必须提供自定义查找、复制全文，或“渲染全部”入口；像 4.1A 那样保留可搜索的明文占位，可以缓解代码/图表区的查找问题。
2. **自动切换引擎的语义变化**：markstream 与 DSH 在引用、脚注、代码块功能上存在差异。大文件模式要可见、可退出，不能把“为性能切换”伪装成没有变化。
3. **按标题切文本的隐性错误**：脚注编号、参考式链接、`\gdef` 宏和跨节锚点都可能跨块；没有全局定义处理就不要做简单分节。
4. **高度估算误差**：图表、图片、公式和字体变化会让占位高度不准确，导致滚动条跳动或锚点偏移。需以稳定 key 和测量缓存管理，不能只在初始化时估算一次。
5. **`content-visibility` 不是万能药**：它主要跳过离屏布局/绘制；首屏的全量解析和 JS 挂载仍在，锚点与焦点行为也可能受影响，必须针对实际引擎 DOM 测试。
6. **不要静默截断**：只渲染前 N 节、或把大文件当作没有后续内容，会造成数据可见性错误；若要限制，只能作为用户明确选择的预览模式。
7. **不要为了性能放宽安全策略**：`html-policy` 保持 `safe`，Mermaid 保持严格模式；worker 解析不应引入 `eval` 或远程代码执行面。
8. **不要把节流当修复**：只给滚动事件加 debounce 会让当前项更新迟滞，却不减少每帧测量量；只做 `React.memo` 也不会缩小最终 DOM。应该先减少每帧工作量与总 DOM 规模。

## 8. 参考文件

- [DocumentBody.tsx](../src/client/DocumentBody.tsx)：整文预处理、目录观察器、滚动高亮、目录面板。
- [DshEngine.tsx](../src/client/DshEngine.tsx)：宿主 `MarkdownText` 与 fence 委托。
- [vueHost.ts](../src/client/vueHost.ts)：markstream-vue 的参数与实际挂载方式。
- [MermaidBlock.tsx](../src/client/MermaidBlock.tsx)：Mermaid 挂载即渲染。
- [textTransform.ts](../src/client/textTransform.ts)、[frontmatter.ts](../src/client/frontmatter.ts)：全文变换与来源解析。
- [styles.ts](../src/client/styles.ts)：目录面板与正文样式。
- DSH 宿主包 `@deepseek-ai/dsh-client-ui-sidebar-documentpreview`：文本分页、`MarkdownText` 文档渲染；`@deepseek-ai/dsh-client-ui-primitives`：宿主 Markdown 解析/渲染实现。
- 样例与生成器：[large-markdown-preview.md](../test/fixtures/large-markdown-preview.md)、[generate-large-md.mjs](../scripts/generate-large-md.mjs)。
