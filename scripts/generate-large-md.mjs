#!/usr/bin/env node
/**
 * Generate the large Markdown preview fixture.
 *
 * The file is deterministic: the same arguments and script revision always
 * produce byte-identical output. It deliberately mixes ordinary chapters with
 * concentrated stress sections (many headings, a huge table, a long code
 * fence, formulas, diagrams, one very long paragraph, deep lists, images,
 * citations and footnotes) so preview performance work can be reproduced.
 *
 * Usage:
 *   node scripts/generate-large-md.mjs
 *   node scripts/generate-large-md.mjs --chapters 120 --out test/fixtures/large-markdown-preview.md
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = new Map()
for (let index = 2; index < process.argv.length; index += 1) {
  const token = process.argv[index]
  if (!token.startsWith('--')) continue
  const value = process.argv[index + 1]?.startsWith('--') ? 'true' : (process.argv[index + 1] ?? 'true')
  args.set(token.slice(2), value)
  if (value !== 'true') index += 1
}

function numberArg(name, fallback, min = 0) {
  const raw = args.get(name)
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value < min) {
    throw new Error(`--${name} must be a number >= ${min}, got ${raw}`)
  }
  return Math.floor(value)
}

const CONFIG = {
  chapters: numberArg('chapters', 140, 0),
  tableRows: numberArg('table-rows', 420, 1),
  codeLines: numberArg('code-lines', 900, 12),
  formulas: numberArg('formulas', 240, 1),
  diagrams: numberArg('diagrams', 24, 0),
  denseSections: numberArg('dense-sections', 120, 0),
  longParagraphChars: numberArg('long-paragraph-chars', 90000, 100),
  wideTableRows: numberArg('wide-table-rows', 80, 1),
  out: resolve(ROOT, args.get('out') ?? 'test/fixtures/large-markdown-preview.md'),
}

const CITATIONS = Array.from({ length: 12 }, (_, index) => (
  `https://example.com/perf/source-${String(index + 1).padStart(2, '0')}`
))

function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const random = mulberry32(0x5EED2026)

const SUBJECTS = [
  '预览窗口', '渲染队列', '块级节点', '目录索引', '代码高亮', '公式排版',
  '图表运行时', '图片解码', '滚动容器', '增量解析器', '文本预处理', '布局引擎',
  '字体度量', '虚拟列表', '缓存分层', '事件循环', '主线程任务', '内存回收',
  '表格列宽', '主题切换', '标题目录', '长文本断行', '滚动锚点', '异步渲染',
]

const ACTIONS = [
  '在首屏渲染前完成预算拆分', '在滚动过程中复用已测量高度', '把大块任务切片到空闲帧',
  '避免对全文反复做正则扫描', '把不可见节点移出活动窗口', '在分页到达时合并重复计算',
  '为图表渲染增加并发上限', '在主题切换后失效旧的高度缓存', '将目录定位改为对数级查找',
  '为代码块延迟启动语法高亮', '在长段落中保持断行策略稳定', '把图片加载推迟到可视区域附近',
  '为流式文本保留稳定的块键', '在内容稳定后再执行一次完整解析', '对重复图表按源码与主题缓存',
  '在滚动事件中只调度一个动画帧', '把影子 DOM 的写入限制在可视窗口', '为大表格提供横向滚动容器',
  '在分页拼接后避免重建整棵组件树', '用请求空闲回调消化低优先级工作', '为脚注与引用解析保留全局定义',
  '在引擎切换时只重建必要的节点', '把耗时的测量从渲染阶段拆出', '让长任务可以被后续输入打断',
]

const RESULTS = [
  '从而降低首屏等待时间', '避免长任务阻塞输入', '减少滚动时的布局抖动', '让内存占用保持平稳',
  '使页面在低配设备上仍可交互', '把帧预算留给真正可见的内容', '防止多次分页造成累计抖动',
  '让大文件在打开瞬间就有反馈', '减少同步样式计算与重排', '使后续增量更新只需要处理尾部',
  '为卡片、表格和代码块留出可预测的高度', '降低图表与公式同时渲染带来的峰值',
]

function pick(list) {
  return list[Math.floor(random() * list.length)]
}

function sentence() {
  const subject = pick(SUBJECTS)
  const action = pick(ACTIONS)
  const result = pick(RESULTS)
  const number = 2 + Math.floor(random() * 96)
  return `${subject}${pick(['需要', '应当', '可以', '适合'])}${action}，${result}，本样本记录的第 ${number} 项观测用于对比不同策略的收益。`
}

function paragraph(targetChars) {
  let text = ''
  while (text.length < targetChars) text += sentence()
  return text
}

function inline(text) {
  return text
    .replace(/\|/gu, '／')
    .replace(/\n+/gu, ' ')
    .trim()
}

function table(rows, columns, headerPrefix) {
  const headers = columns <= 8
    ? ['编号', '模块', '场景', '样本量', 'P50(ms)', 'P95(ms)', '内存(MB)', '备注']
    : Array.from({ length: columns }, (_, index) => `指标 ${String(index + 1).padStart(2, '0')}`)
  const lines = [
    `| ${headers.slice(0, columns).join(' | ')} |`,
    `| ${headers.slice(0, columns).map(() => '---').join(' | ')} |`,
  ]
  for (let row = 0; row < rows; row += 1) {
    const cells = columns <= 8
      ? [
          `${headerPrefix}-${String(row + 1).padStart(4, '0')}`,
          pick(SUBJECTS),
          pick(['冷启动', '连续滚动', '主题切换', '目录跳转', '分页追加', '窗口缩放']),
          String(500 + ((row * 37) % 4500)),
          (1.2 + ((row * 13) % 90) / 10).toFixed(1),
          (6 + ((row * 29) % 180) / 10).toFixed(1),
          String(24 + ((row * 17) % 260)),
          '样本数据，仅用于压测',
        ]
      : Array.from({ length: columns }, (_, column) => (
          `c${String(column + 1).padStart(2, '0')}=${((row + 3) * (column + 5)) % 997}`
        ))
    lines.push(`| ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}

function codeBlock(lineCount) {
  // Opening fence + one metadata comment + body + closing fence must total
  // exactly lineCount. Only complete functions are added; the remaining body
  // space is filled with harmless comment lines so every block is valid source.
  const lines = ['```ts', '// 生成的压力测试代码：只用于观察语法高亮与长代码块渲染成本。']
  const targetBodyLines = Math.max(0, lineCount - 3)
  let index = 0
  while (targetBodyLines - (lines.length - 2) >= 9) {
    const id = String(index).padStart(4, '0')
    const weight = (index % 17) + 2
    lines.push(
      `export function computeMetric_${id}(samples: readonly number[], factor = ${weight}): number {`,
      `  let total = 0`,
      `  for (let position = 0; position < samples.length; position += 1) {`,
      `    const value = samples[position] ?? 0`,
      `    total += value * factor + (position % ${weight + 3})`,
      `  }`,
      `  return Number((total / Math.max(1, samples.length)).toFixed(3))`,
      `}`,
      ``,
    )
    index += 1
  }
  let padding = 0
  while (targetBodyLines - (lines.length - 2) > 0) {
    lines.push(`// 压测填充行 ${String(padding + 1).padStart(3, '0')}：保持该代码块的总行数稳定。`)
    padding += 1
  }
  lines.push('```')
  return lines.join('\n')
}

function mermaid(index) {
  const a = 10 + ((index * 7) % 89)
  const b = 20 + ((index * 11) % 79)
  const c = 5 + ((index * 13) % 60)
  return [
    '```mermaid',
    `%% 压力测试图 ${String(index + 1).padStart(2, '0')}`,
    'flowchart LR',
    `  A["采集 ${a}"] --> B["解析 ${b}"]`,
    `  B --> C["块级缓存 ${c}"]`,
    `  B --> D["引用与脚注"]`,
    '  C --> E["可视窗口"]',
    '  D --> E',
    '  E --> F["绘制与交互"]',
    '  F -.-> G["性能指标"]',
    '```',
  ].join('\n')
}

function mermaidSequence(index) {
  return [
    '```mermaid',
    `%% 压力测试时序图 ${String(index + 1).padStart(2, '0')}`,
    'sequenceDiagram',
    '  participant U as 用户',
    '  participant P as 预览器',
    '  participant R as 渲染器',
    '  participant C as 目录',
    `  U->>P: 打开第 ${index + 1} 个大文件`,
    '  P->>R: 按块提交可见窗口',
    '  R-->>P: 上报高度与稳定状态',
    '  P->>C: 合并标题索引',
    '  C-->>U: 展示当前章节',
    '```',
  ].join('\n')
}

function sectionTitle(index) {
  return `${String(index + 1).padStart(3, '0')} · ${pick(SUBJECTS)}与${pick(ACTIONS).slice(0, 8)}`
}

function nestedList(depth, prefix) {
  const lines = []
  for (let level = 0; level < depth; level += 1) {
    const indent = '  '.repeat(level)
    lines.push(`${indent}- ${prefix}第 ${level + 1} 层：${pick(SUBJECTS)}需要保留稳定的列表语义。`)
  }
  return lines.join('\n')
}

function formula(index) {
  const n = index + 1
  return [
    '$$',
    `\\operatorname{score}_{${n}} = \\frac{1}{N}\\sum_{i=1}^{N} w_{${n},i}\\,x_i + \\lambda\\sqrt{\\frac{1}{N}\\sum_{i=1}^{N}(x_i-\\bar x)^2}`,
    '$$',
  ].join('\n')
}

const parts = []
const add = (...chunks) => {
  for (const chunk of chunks) parts.push(chunk)
}

// ---------------------------------------------------------------------------
// Frontmatter and introduction
// ---------------------------------------------------------------------------
add('---')
add('title: "大文件 Markdown 预览压测样本"')
add('author: "dsh-markdown-enhanced-preview"')
add('date: 2026-12-22')
add('tags:')
add('  - 性能测试')
add('  - Markdown')
add('  - 大文件')
add('citations:')
for (const citation of CITATIONS) add(`  - ${citation}`)
add('---', '')

add('# 大文件 Markdown 预览压测样本', '')
add('> 这是一份用于复现「大文件 Markdown 预览卡顿」的确定性样本。它同时包含正常篇幅的章节与集中压力的边界区块，便于分别观察首屏、滚动、目录跳转、公式、图表和代码块的性能。', '')
add(
  '本文档由 `scripts/generate-large-md.mjs` 生成，默认包含 ' +
  `${CONFIG.chapters} 个常规章节、${CONFIG.denseSections} 个密集小节、` +
  `${CONFIG.tableRows} 行宽表、${CONFIG.codeLines} 行代码块、${CONFIG.formulas} 个独立公式和 ` +
  `${CONFIG.diagrams} 个 Mermaid 图表。所有数据均为合成数据，不包含真实业务信息。`,
  '',
)
add('## 使用方式', '')
add(
  '1. 在 DSH 右侧栏用「Markdown（增强）」打开本文件，先在默认 DSH 渲染下记录首屏与滚动体验。\n' +
  '2. 用工具栏按钮切换到 markstream，按相同路径重复操作，比较两种引擎的差异。\n' +
  '3. 结合 Chrome Performance 面板、`PerformanceObserver` 长任务记录和 React DevTools，分别观察解析、渲染、布局与脚本时间。\n' +
  '4. 用文首的压力测试入口直接跳到边界区块，避免每次都从头滚动。',
  '',
)
add('| 压力区块 | 主要观察点 | 预期容易出问题的环节 |', '| --- | --- | --- |')
add('| 密集标题与长文档 | 标题很多时的目录、观察器与首屏 | 全文 MutationObserver、目录渲染 |')
add('| 超大表格 | 宽表与大量单元格 | 同步布局、横向滚动、样式计算 |')
add('| 超长代码块 | 超长单块代码与单行 JSON | 语法高亮、长行排版 |')
add('| 公式密集区 | 行内公式与独立公式 | KaTeX 排版、字体测量 |')
add('| 图表密集区 | 多个 Mermaid 同时出现 | 图表运行时并发、重复 SVG |')
add('| 长段落与超长链接 | 单个超长文本节点与长 URL | 断行、内联解析、可访问链接处理 |')
add('| 深层嵌套列表 | 多层缩进列表 | 嵌套块解析与缩进样式 |')
add('| 图片、引用与脚注 | 重复图片、citation 与脚注 | 图片解码、点击委托、引用来源查找 |')
add('')

add('## 压力测试入口', '')
add('| 压力区块 | 直接跳转 |', '| --- | --- |')
for (const [label, anchor] of [
  ['密集标题与长文档', '#压力测试-A：密集标题与长文档'],
  ['超大表格', '#压力测试-B：超大表格'],
  ['超长代码块', '#压力测试-C：超长代码块'],
  ['公式密集区', '#压力测试-D：公式密集区'],
  ['图表密集区', '#压力测试-E：图表密集区'],
  ['长段落与超长链接', '#压力测试-F：长段落与超长链接'],
  ['深层嵌套列表', '#压力测试-G：深层嵌套列表'],
  ['图片、引用与脚注', '#压力测试-H：图片、引用与脚注'],
]) {
  add(`| ${label} | [跳到本节](${anchor}) |`)
}
add('')

// ---------------------------------------------------------------------------
// Stress sections
// ---------------------------------------------------------------------------
add('## 压力测试 A：密集标题与长文档', '')
add(
  '这一节由许多短小的 H3/H4 小节组成，用来单独放大「标题数量」对目录收集、目录渲染与滚动定位的影响。每个小节都包含少量正文、列表和行内代码，不包含重型图表。',
  '',
)
for (let index = 0; index < CONFIG.denseSections; index += 1) {
  const id = String(index + 1).padStart(3, '0')
  add(`### A.${id} ${pick(SUBJECTS)}的局部观测`, '')
  add(`${paragraph(110 + (index % 5) * 20)} 本小节使用 \`marker-${id}\` 标记，并引用前文。[citation:${(index % CITATIONS.length) + 1}]`, '')
  add(`#### A.${id}.1 细粒度检查项`, '')
  add(`- 标题层级的稳定键：\`h3-${id}\` / \`h4-${id}\`。`)
  add(`- 目录项的唯一文本：${pick(ACTIONS)}。`)
  add(`- 滚动定位的边界：标题顶部距离滚动容器顶部 100px 以内。`, '')
}

add('## 压力测试 B：超大表格', '')
add(
  '下面先给出一张有大量行的常规列宽表格，再给出一张列数很多的横向宽表。表格本身没有异步逻辑，主要用于观察单元格数量、列宽计算和横向滚动对主线程的影响。',
  '',
)
add('### B.1 大量行表格', '')
add(`<!-- rows=${CONFIG.tableRows} columns=8 -->`, '')
add(table(CONFIG.tableRows, 8, 'ROW'), '')
add('### B.2 超宽表格', '')
add(`<!-- rows=${CONFIG.wideTableRows} columns=24 -->`, '')
add(table(CONFIG.wideTableRows, 24, 'WIDE'), '')

add('## 压力测试 C：超长代码块', '')
add(
  '这一节的单个 fenced code 块接近整份文档中最大的不可分割块之一。不同渲染器可能在高亮启动时机、是否按行切片、是否为长行创建额外 DOM 上采取不同策略。',
  '',
)
add('### C.1 TypeScript 长代码块', '')
add(`<!-- code-lines=${CONFIG.codeLines} -->`, '')
add(codeBlock(CONFIG.codeLines), '')
add('### C.2 单行超长 JSON', '')
add('```json')
add(`{"trace":"${'x'.repeat(24000)}","entries":[${Array.from({ length: 80 }, (_, index) => `{"id":${index},"value":${index * 7}}`).join(',')}],"ok":true}`)
add('```', '')

add('## 压力测试 D：公式密集区', '')
add(
  '公式区混合行内公式与独立块公式。每个独立公式使用不同的编号，避免简单的源码级去重掩盖真实成本。',
  '',
)
for (let index = 0; index < CONFIG.formulas; index += 1) {
  const id = String(index + 1).padStart(3, '0')
  add(`### D.${id} 公式组 ${id}`, '')
  add(`行内公式 $\\alpha_{${index + 1}}=\\frac{\\beta_{${index + 1}}}{1+\\gamma_{${index + 1}}}$ 用来检查行内排版成本。[citation:${(index % CITATIONS.length) + 1}]`, '')
  add(formula(index), '')
}

add('## 压力测试 E：图表密集区', '')
add(
  '所有 Mermaid 图表都各自使用独立源码。默认 DSH 渲染器会借助宿主或本插件的 Mermaid 运行时；若运行时缺失，图表会降级为源码与错误说明。无论成功还是失败，都应关注它们是否在同一时刻一起启动。',
  '',
)
for (let index = 0; index < CONFIG.diagrams; index += 1) {
  add(`### E.${String(index + 1).padStart(2, '0')} 图表 ${String(index + 1).padStart(2, '0')}`, '')
  add(index % 6 === 5 ? mermaidSequence(index) : mermaid(index), '')
  add('')
}

add('## 压力测试 F：长段落与超长链接', '')
add(
  '以下段落的单行长度远大于普通正文。它用于观察单一文本节点的断行、选择、无障碍树和滚动绘制成本；这类输入与「很多短段落」的成本结构完全不同。',
  '',
)
const longParagraphCount = 3
for (let index = 0; index < longParagraphCount; index += 1) {
  add(paragraph(Math.ceil(CONFIG.longParagraphChars / longParagraphCount)), '')
}
add(
  `这是一条超长 URL 的普通链接：[超长链接样本](https://example.com/perf/long-url?trace=${'a'.repeat(1800)})。` +
  '它用于确认链接清理、引用标记查找与点击委托不会因为超长属性值而额外拖慢滚动。',
  '',
)
add(
  '此外还有一段包含大量行内标记的文本：' +
  Array.from({ length: 120 }, (_, index) => `**片段 ${index + 1}** 与 \`token-${index + 1}\``).join('、') +
  '。',
  '',
)

add('## 压力测试 G：深层嵌套列表', '')
add(
  '以下列表每层缩进两格，层级较深。它不是典型写作内容，但可以暴露递归渲染、缩进解析和样式选择器的成本。',
  '',
)
for (let index = 0; index < 5; index += 1) {
  add(`### G.${index + 1} 嵌套列表 ${index + 1}`, '')
  add(nestedList(24, `列表 ${index + 1} `), '')
  add('')
}
add('### G.6 任务列表', '')
for (let index = 0; index < 120; index += 1) {
  add(`- [${index % 3 === 0 ? 'x' : ' '}] 检查项 ${String(index + 1).padStart(3, '0')}：${pick(ACTIONS)}`)
}
add('')

add('## 压力测试 H：图片、引用与脚注', '')
add(
  '这一节重复引用同一个本地 SVG 图片，并混合 citation 与脚注。图片路径相对于本文件解析，指向仓库的 `docs/preview.svg`；重复引用可用于观察图片解码缓存与灯箱点击委托。',
  '',
)
for (let index = 0; index < 12; index += 1) {
  add(`![性能压测占位图 ${index + 1}：Markdown 增强预览示意](../../docs/preview.svg)`, '')
}
add('### H.1 Citation 与脚注', '')
add(
  'citation 标记会在预处理阶段被替换成带 `dsh-citation` 片段的链接：' +
  Array.from({ length: 12 }, (_, index) => `[citation:${index + 1}]`).join(' ') + '。' +
  '脚注用于检验全局引用解析与面板滚动定位[^perf-note-1][^perf-note-2]。',
  '',
)

// ---------------------------------------------------------------------------
// Ordinary chapters: the bulk of the fixture
// ---------------------------------------------------------------------------
add('## 常规章节', '')
add(
  '下面进入常规章节。这些章节的结构接近真实技术文档：每个章节有概述、若干小节、表格、代码、列表、公式和引用。它们提供总量与正常内容分布，避免样本看起来只有极端边界。',
  '',
)
for (let chapter = 0; chapter < CONFIG.chapters; chapter += 1) {
  const number = String(chapter + 1).padStart(3, '0')
  const keyword = pick(SUBJECTS)
  add(`## 第 ${number} 章 ${keyword}与${pick(ACTIONS).slice(0, 8)}`, '')
  add(paragraph(200 + (chapter % 4) * 40) + ` 本章编号为 ${number}，用于提供真实文档的体量。[citation:${(chapter % CITATIONS.length) + 1}]`, '')

  for (let sub = 0; sub < 3; sub += 1) {
    add(`### ${number}.${sub + 1} ${pick(SUBJECTS)}：${pick(RESULTS)}`, '')
    add(paragraph(140 + ((chapter + sub) % 4) * 30), '')
    add(table(7 + ((chapter + sub) % 4), 6, `T${number}-${sub + 1}`), '')
    add(codeBlock(18 + ((chapter + sub) % 3) * 4), '')
    add(`- 观察项一：${pick(ACTIONS)}。`)
    add(`- 观察项二：${pick(SUBJECTS)}在 ${5 + (chapter % 20)} 次重复操作后是否保持稳定。`)
    add(`- 观察项三：${pick(RESULTS)}。`, '')
    add(`> 章节摘录：${pick(ACTIONS)}，并记录 P95 与长任务数量。[citation:${((chapter + sub) % CITATIONS.length) + 1}]`, '')
    add(`行内公式示例：$q_{${chapter + 1},${sub + 1}}=\\frac{\\sum_{i=1}^{n} v_i}{n}$。`, '')
    add(formula(chapter * 3 + sub), '')
  }
  add('---', '')
}

// Footnote definitions and a conventional reference section keep the fixture
// compatible with readers that only treat the document tail as references.
add('## 参考资料', '')
for (let index = 0; index < CITATIONS.length; index += 1) {
  add(`${index + 1}. [压测来源 ${String(index + 1).padStart(2, '0')}](${CITATIONS[index]})`)
}
add('')
add('[^perf-note-1]: 这是第一条脚注，用来观察脚注引用与脚注区块在不同渲染器中的编号方式。')
add('[^perf-note-2]: 这是第二条脚注，源码中保留了较长的说明文字，以便检查脚注点击后的滚动定位。')
add('')

const output = `${parts.join('\n').replace(/\n{3,}/gu, '\n\n').trimEnd()}\n`
mkdirSync(dirname(CONFIG.out), { recursive: true })
writeFileSync(CONFIG.out, output, 'utf8')

const bytes = statSync(CONFIG.out).size
// Match the Host's line semantics: a final newline terminates the last line
// instead of starting an empty one.
const lines = output.split('\n').length - (output.endsWith('\n') ? 1 : 0)
console.log(`generated ${CONFIG.out}`)
console.log(`  bytes: ${bytes} (${(bytes / 1024 / 1024).toFixed(2)} MiB)`)
console.log(`  lines: ${lines}`)
console.log(`  headings: ${(output.match(/^#{1,6} /gmu) ?? []).length}`)
console.log(`  chapters: ${CONFIG.chapters}, dense sections: ${CONFIG.denseSections}, diagrams: ${CONFIG.diagrams}`)
