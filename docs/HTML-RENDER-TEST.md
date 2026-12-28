# DSH 渲染模式 HTML 验收

> 在预览工具栏保持 **DSH 渲染**，逐项检查下面的效果。
>
> 完整 DSH 渲染与 HTML 验收需要 DSH 0.2.2 及以上（0.2.x / 0.3.x / 0.4.x 均可）；DSH 0.2.0 / 0.2.1 会自动回退到 markstream-vue。

## 1. 折叠流程图（默认收起）

下面应显示一条 `flowchart` 折叠标题；点击展开后是 DSH 渲染的 Mermaid 图。

<details>
<summary>flowchart</summary>

```mermaid
flowchart LR
  A[打开文件] --> B{DSH 渲染?}
  B -->|是| C[原生 details 折叠]
  B -->|否| D[切换回 DSH 渲染]
```

</details>

## 2. 默认收起与嵌套

<details>
<summary>点击展开：嵌套折叠</summary>

外层正文，支持 **粗体**、`行内代码` 和列表：

- 第一项
- 第二项

<details>
<summary>内层 flowchart</summary>

```mermaid
flowchart TD
  Start --> End
```

</details>

</details>

## 3. 摘要中的 Markdown 与行内 HTML

<details>
<summary><strong>带格式的 summary</strong> 与 <code>flowchart</code></summary>

正文 <u>下划线</u>、<mark>高亮</mark>、<kbd>Ctrl</kbd>、H<sub>2</sub>O、x<sup>2</sup>、<small>小字</small>。

</details>

## 4. 段落与标题中的内联 HTML

这是普通段落里的 <u>下划线</u>、<strong>加粗</strong>、<em>斜体</em>、<del>删除</del>、<ins>插入</ins>、<mark>高亮</mark>、<kbd>Ctrl+C</kbd> 和 <abbr title="HyperText Markup Language">HTML</abbr>。

## 带 <u>下划线</u> 的标题

## 5. 块级标签

<div style="display:none" onclick="alert('blocked')">

<div>
<p>这是一个 <code>div</code> 内的段落。</p>
<blockquote>引用块中的 <mark>高亮</mark>。</blockquote>
<ul>
<li>列表项 A</li>
<li>列表项 B</li>
</ul>
<table>
<thead><tr><th>列 A</th><th>列 B</th></tr></thead>
<tbody><tr><td>1</td><td>2</td></tr></tbody>
</table>
<pre><code>if (a &lt; b) { **不会解析成 Markdown** }</code></pre>
</div>

</div>

## 6. 安全过滤

下面的 `onclick`、`style`、`script` 和 `javascript:` 链接都不应生效或被渲染：

<div onclick="alert(1)" style="color:red">
<script>alert(1)</script>
<a href="javascript:alert(1)" target="_blank">危险链接（只显示文字）</a>
</div>

## 7. 代码块中的 HTML 保持原样

```html
<details>
  <summary>示例源码，不应折叠</summary>
  <p>这里应显示为代码。</p>
</details>
```

行内代码也要保持原样：`<details><summary>not a fold</summary></details>`。
