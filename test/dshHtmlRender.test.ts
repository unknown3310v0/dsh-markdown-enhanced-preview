import assert from 'node:assert/strict'
import test from 'node:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HtmlBlock } from '../src/client/DshHtmlBlock'

function StubMarkdown({ text }: { text?: string }): React.ReactElement {
  return React.createElement('div', { 'data-md-stub': '1' }, text ?? '')
}

function render(source: string): string {
  return renderToStaticMarkup(React.createElement(HtmlBlock, {
    source,
    streaming: false,
    MarkdownText: StubMarkdown as unknown as React.ComponentType<Record<string, unknown>>,
    labels: {},
    pathImages: {},
    baseUri: 'http://localhost/',
    documentPath: '/w/doc.md',
  }))
}

test('renders details as a native collapsible with summary and body', () => {
  const html = render([
    '<details open>',
    '<summary>flowchart</summary>',
    '',
    'Some **bold** text',
    '',
    '```mermaid',
    'flowchart LR',
    'A --> B',
    '```',
    '',
    '</details>',
  ].join('\n'))
  assert.match(html, /<details[^>]*data-mep-html="details"[^>]*open=""/u)
  assert.match(html, /<details[^>]*><summary data-mep-html="summary">flowchart<\/summary><div class="mep-html-details-body">/u)
  assert.match(html, /Some \*\*bold\*\* text/u)
  assert.match(html, /```mermaid/u)
})

test('renders inline HTML as elements instead of literal tags', () => {
  const html = render('<p>hello <u>under</u> and <mark>marked</mark></p>')
  assert.match(html, /<p data-mep-html="p">hello <u data-mep-html="u">under<\/u> and <mark data-mep-html="mark">marked<\/mark><\/p>/u)
})

test('renders a paragraph with inline HTML without breaking the paragraph wrapper', () => {
  const html = render('前文 <u>下划线</u> 后文')
  assert.equal(html, '<div class="mep-html-block"><p class="mep-html-paragraph">前文 <u data-mep-html="u">下划线</u> 后文</p></div>')
})

test('drops dangerous markup and attributes from the rendered tree', () => {
  const html = render('<div onclick="alert(1)" style="color:red"><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="ok.png" onerror="alert(1)"></div>')
  assert.doesNotMatch(html, /onclick|onerror|style=|javascript:|<script/u)
  assert.match(html, /<a data-mep-html="a">x<\/a>/u)
  assert.match(html, /<img data-mep-html="img" src="http:\/\/localhost\/api\/file\?path=%2Fw%2Fok\.png" alt=""\s*\/?>/u)
})

test('adds safe target/rel defaults to external raw anchors', () => {
  const html = render('<p><a href="https://example.com/a">external</a></p>')
  assert.match(html, /<a data-mep-html="a" href="https:\/\/example\.com\/a" target="_blank" rel="noopener noreferrer">external<\/a>/u)
})

test('keeps pre/code content literal instead of running Markdown on it', () => {
  const html = render('<pre><code>if (a &lt; b) { **x** }</code></pre>')
  assert.match(html, /<pre data-mep-html="pre"><code data-mep-html="code">if \(a &lt; b\) \{ \*\*x\*\* \}<\/code><\/pre>/u)
  assert.doesNotMatch(html, /data-md-stub/u)
})

test('wraps raw tables in a horizontal scroll container', () => {
  const html = render('<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>')
  assert.match(html, /<div class="mep-html-table-wrap" tabindex="0"><table data-mep-html="table">/u)
  assert.match(html, /<th data-mep-html="th">A<\/th>/u)
})

test('renders no body wrapper for an empty closed details element', () => {
  const html = render('<details><summary>empty</summary></details>')
  assert.match(html, /<details data-mep-html="details"><summary data-mep-html="summary">empty<\/summary><\/details>/u)
  assert.doesNotMatch(html, /mep-html-details-body/u)
})
