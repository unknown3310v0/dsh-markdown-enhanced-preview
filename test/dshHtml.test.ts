import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BLOCK_HTML_TAGS,
  HTML_FENCE_LANG,
  HTML_FENCE_META,
  parseHtmlNodes,
  sanitizeHtmlAttrs,
  transformDshHtml,
  type HtmlNode,
} from '../src/client/dshHtml'

const fence = (content: string): string => [
  '```' + HTML_FENCE_LANG + ' ' + HTML_FENCE_META,
  content,
  '```',
].join('\n')

function elementTag(node: HtmlNode | undefined): string | undefined {
  return node?.type === 'element' ? node.tag : undefined
}

test('wraps a details block containing Markdown and a fenced diagram', () => {
  const source = [
    '<details open>',
    '<summary>flowchart</summary>',
    '',
    '```mermaid',
    'flowchart LR',
    'A --> B',
    '```',
    '',
    '</details>',
    '',
  ].join('\n')
  const out = transformDshHtml(source)
  assert.ok(out.startsWith('````' + HTML_FENCE_LANG + ' ' + HTML_FENCE_META + '\n'))
  assert.match(out, /<summary>flowchart<\/summary>/u)
  assert.match(out, /```mermaid\nflowchart LR\nA --> B\n```/u)
  assert.ok(out.endsWith('\n````\n'))
  assert.ok(BLOCK_HTML_TAGS.has('details'))
})

test('does not transform HTML examples inside fenced or inline code', () => {
  const fenced = ['```md', '<details><summary>x</summary></details>', '```'].join('\n')
  assert.equal(transformDshHtml(fenced), fenced)
  const inline = 'Use `<details>` or `<u>x</u>` in prose.'
  assert.equal(transformDshHtml(inline), inline)
})

test('keeps autolinks and angle-bracket prose literal', () => {
  for (const source of ['<a@example.com>', '<https://example.com>', '<u@x>', 'a < b']) {
    assert.equal(transformDshHtml(source), source)
  }
})

test('wraps plain paragraphs and headings that contain inline HTML', () => {
  const paragraph = '这是 <u>下划线</u> 和 <mark>高亮</mark>。'
  assert.equal(transformDshHtml(paragraph), fence(paragraph))
  const heading = '## 标题 <u>下划线</u> ##'
  assert.equal(transformDshHtml(heading), fence('<h2>标题 <u>下划线</u></h2>'))
})

test('keeps an incomplete block literal until its closing tag arrives', () => {
  const source = ['<details>', '<summary>flowchart</summary>', '', 'body', ''].join('\n')
  assert.equal(transformDshHtml(source), source)
})

test('leaves unsupported block containers unchanged while handling paragraphs', () => {
  const list = '- item <u>u</u>'
  assert.equal(transformDshHtml(list), list)
  const quote = '> quote <u>u</u>'
  assert.equal(transformDshHtml(quote), quote)
})

test('parses details and summary as real nested elements', () => {
  const ast = parseHtmlNodes('<details open><summary>flowchart</summary>\n\n```mermaid\nflowchart LR\n</details>\n```\n\n</details>')
  assert.equal(ast.length, 1)
  const details = ast[0]
  assert.equal(details.type, 'element')
  if (details.type !== 'element') return
  assert.equal(details.tag, 'details')
  assert.deepEqual(details.attrs, [{ name: 'open', value: null }])
  const summary = details.children.find(child => child.type === 'element' && child.tag === 'summary')
  assert.equal(elementTag(summary), 'summary')
  const text = details.children.filter(child => child.type === 'text').map(child => child.value).join('')
  assert.match(text, /```mermaid[\s\S]*<\/details>/u)
})

test('allows u and other harmless inline semantic tags', () => {
  const ast = parseHtmlNodes('<p>hello <u>under</u> <mark>hi</mark> <kbd>Ctrl</kbd></p>')
  const p = ast[0]
  assert.equal(p.type, 'element')
  if (p.type !== 'element') return
  const tags = p.children.filter(child => child.type === 'element').map(child => child.tag)
  assert.deepEqual(tags, ['u', 'mark', 'kbd'])
})

test('drops dangerous tags, event handlers, styles, and javascript URLs', () => {
  const ast = parseHtmlNodes('<div onclick="alert(1)" style="color:red"><script>alert(1)</script><iframe src="https://x.test"></iframe><a href="javascript:alert(1)" target="_blank">x</a><img src="ok.png" onerror="alert(1)"></div>')
  const div = ast[0]
  assert.equal(div.type, 'element')
  if (div.type !== 'element') return
  assert.deepEqual(div.attrs, [])
  const flat = JSON.stringify(div)
  assert.doesNotMatch(flat, /script|iframe|onclick|onerror|javascript:|style/u)
  const img = div.children.find(child => child.type === 'element' && child.tag === 'img')
  assert.ok(img !== undefined)
  if (img?.type === 'element') {
    assert.deepEqual(img.attrs, [{ name: 'src', value: 'ok.png' }])
  }
})

test('sanitizes anchor targets and forces safe external links', () => {
  assert.deepEqual(
    sanitizeHtmlAttrs('a', [{ name: 'href', value: 'https://example.com/a' }]),
    [
      { name: 'href', value: 'https://example.com/a' },
      { name: 'target', value: '_blank' },
      { name: 'rel', value: 'noopener noreferrer' },
    ],
  )
  assert.deepEqual(
    sanitizeHtmlAttrs('a', [{ name: 'href', value: 'https://example.com/a' }, { name: 'target', value: '_self' }]),
    [
      { name: 'href', value: 'https://example.com/a' },
      { name: 'target', value: '_self' },
    ],
  )
  assert.deepEqual(
    sanitizeHtmlAttrs('a', [
      { name: 'href', value: 'https://example.com/a' },
      { name: 'target', value: '_blank' },
      { name: 'rel', value: 'opener nofollow' },
    ]),
    [
      { name: 'href', value: 'https://example.com/a' },
      { name: 'target', value: '_blank' },
      { name: 'rel', value: 'nofollow noopener noreferrer' },
    ],
  )
  assert.deepEqual(
    sanitizeHtmlAttrs('a', [{ name: 'href', value: '#section' }, { name: 'target', value: '_blank' }]),
    [{ name: 'href', value: '#section' }],
  )
  for (const value of ['javascript:alert(1)', ' java\nscript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'java&NewLine;script:alert(1)']) {
    assert.deepEqual(sanitizeHtmlAttrs('a', [{ name: 'href', value }]), [], value)
  }
})

test('drops unsafe image sources and non-allowlisted attributes', () => {
  assert.deepEqual(
    sanitizeHtmlAttrs('img', [
      { name: 'src', value: 'img/a.png' },
      { name: 'srcset', value: 'x 2x' },
      { name: 'onerror', value: 'alert(1)' },
    ]),
    [{ name: 'src', value: 'img/a.png' }],
  )
  assert.deepEqual(sanitizeHtmlAttrs('img', [{ name: 'src', value: 'javascript:alert(1)' }]), [])
})

test('keeps pre/code text literal and auto-closes common optional tags', () => {
  const literal = parseHtmlNodes('<pre><code>if (a &lt; b) { **x** }</code></pre>')
  const pre = literal[0]
  assert.equal(pre.type, 'element')
  if (pre.type !== 'element') return
  const code = pre.children[0]
  assert.equal(code.type, 'element')
  if (code.type !== 'element') return
  const text = code.children[0]
  assert.equal(text?.type, 'text')
  if (text?.type === 'text') assert.match(text.value, /a &lt; b/u)

  const list = parseHtmlNodes('<p>one<p>two<ul><li>a<li>b</ul>')
  assert.deepEqual(list.map(elementTag), ['p', 'p', 'ul'])
  const ul = list[2]
  if (ul.type === 'element') {
    assert.equal(ul.children.filter(child => child.type === 'element').length, 2)
  }
})

test('drops inert unsupported wrappers while retaining safe children', () => {
  const ast = parseHtmlNodes('<form><label>Name</label><b>bold</b></form>')
  const text = ast.filter(node => node.type === 'text').map(node => node.value).join('')
  assert.match(text, /Name/u)
  const bold = ast.find(node => node.type === 'element' && node.tag === 'b')
  assert.equal(elementTag(bold), 'b')
})

test('handles CRLF documents, including fenced diagrams after HTML blocks', () => {
  const source = [
    '<details><summary>flowchart</summary>',
    '',
    '```mermaid',
    'flowchart LR',
    'A --> B',
    '```',
    '',
    '</details>',
    '',
  ].join('\r\n')
  const out = transformDshHtml(source)
  assert.match(out, /^````mep-html mep-html-internal\n/u)
  assert.equal(transformDshHtml(out), out)
  const ast = parseHtmlNodes(source)
  assert.equal(elementTag(ast[0]), 'details')
})

test('does not let a void embed element swallow the rest of the document', () => {
  const ast = parseHtmlNodes('<div>before<embed src="x">after</div><b>tail</b>')
  assert.deepEqual(ast.map(elementTag), ['div', 'b'])
  assert.match(JSON.stringify(ast), /after/u)
})

test('drops raw-text elements until a valid end tag and keeps following content', () => {
  const ast = parseHtmlNodes('<div><script>alert(1)</script x><b>kept</b></div>')
  const flat = JSON.stringify(ast)
  assert.doesNotMatch(flat, /alert|script/u)
  assert.match(flat, /kept/u)
})

test('drops nested foreign content without leaking the rest', () => {
  const ast = parseHtmlNodes('<div><svg><svg></svg><script>x</script></svg><b>kept</b></div>')
  const flat = JSON.stringify(ast)
  assert.doesNotMatch(flat, /<svg|script|x<\/script>/u)
  assert.match(flat, /kept/u)
})

test('drops RCDATA title content instead of parsing its markup', () => {
  const ast = parseHtmlNodes('<title><img src="x"></title><b>ok</b>')
  assert.deepEqual(ast.map(elementTag), ['b'])
  assert.doesNotMatch(JSON.stringify(ast), /img/u)
})

test('keeps list, blockquote, table, and footnote blocks literal when they contain inline HTML', () => {
  const cases = [
    '- item <u>u</u>\n  continuation with <mark>x</mark>',
    '> first <u>u</u>\nlazy continuation <mark>x</mark>',
    'A | B\n--- | ---\n<mark>x</mark> | y',
    '[^1]: note with <u>u</u>\n    continued <mark>x</mark>',
  ]
  for (const source of cases) assert.equal(transformDshHtml(source), source)
})

test('still transforms a top-level paragraph after a completed list or table', () => {
  const listThenParagraph = '- item <u>u</u>\n\nparagraph <mark>x</mark>'
  const listOut = transformDshHtml(listThenParagraph)
  assert.equal(listOut, '- item <u>u</u>\n\n' + fence('paragraph <mark>x</mark>'))
  const tableThenParagraph = 'A | B\n--- | ---\n1 | 2\n\nparagraph <mark>x</mark>'
  const tableOut = transformDshHtml(tableThenParagraph)
  assert.equal(tableOut, 'A | B\n--- | ---\n1 | 2\n\n' + fence('paragraph <mark>x</mark>'))
})

test('does not inject fences inside HTML comments or raw-text elements', () => {
  const comment = '<!--\n<details><summary>s</summary>\ninside\n</details>\n-->'
  assert.equal(transformDshHtml(comment), comment)
  const script = [
    '<script>',
    'const html = "<details><summary>s</summary></details>"',
    '</script>',
    '',
    '<details><summary>x</summary>',
    '',
    'body',
    '',
    '</details>',
  ].join('\n')
  const out = transformDshHtml(script)
  assert.match(out, /^<script>\nconst html = "<details><summary>s<\/summary><\/details>"\n<\/script>\n\n```mep-html mep-html-internal\n/u)
})

test('transforms a second HTML block that follows a closing tag on the same line', () => {
  const out = transformDshHtml('<details><summary>a</summary></details> <details><summary>b</summary></details>')
  assert.equal(out.match(/mep-html mep-html-internal/gu)?.length, 2)
})
