import test from 'node:test'
import assert from 'node:assert/strict'
import { applyCitationLinks, rewriteDshAnchorLinks, rewriteLocalImages } from '../src/client/textTransform'

const tooltip = 'Open citation source'
const missingTooltip = 'No citation source configured'

test('turns a citation marker into a normal Markdown link', () => {
  const out = applyCitationLinks('See [citation:1].', {
    sources: ['https://example.com/a'],
    tooltip,
    missingTooltip,
  })
  assert.equal(out, `See [1](<https://example.com/a#dsh-citation=1> "${tooltip}").`)
})

test('reports a missing source through a dead destination and the missing tooltip', () => {
  const out = applyCitationLinks('[citation:2]', { sources: [], tooltip, missingTooltip })
  assert.equal(
    out,
    `[2](<https://dsh-citation.invalid/2#dsh-citation=2> "${missingTooltip}")`,
  )
})

test('replaces an existing marker fragment and keeps a source fragment', () => {
  const previous = applyCitationLinks('[citation:1]', {
    sources: ['https://example.com/a#dsh-citation=9'],
    tooltip,
    missingTooltip,
  })
  assert.equal(previous, `[1](<https://example.com/a#dsh-citation=1> "${tooltip}")`)

  const withFragment = applyCitationLinks('[citation:1]', {
    sources: ['https://example.com/a#section'],
    tooltip,
    missingTooltip,
  })
  assert.equal(withFragment, `[1](<https://example.com/a#section&dsh-citation=1> "${tooltip}")`)
})

test('escapes quotes and backslashes in the tooltip', () => {
  const out = applyCitationLinks('[citation:1]', {
    sources: ['https://example.com/a'],
    tooltip: 'say "hi" \\ bye',
    missingTooltip,
  })
  assert.equal(out, `[1](<https://example.com/a#dsh-citation=1> "say \\"hi\\" \\\\ bye")`)
})

test('leaves inline code and fenced code literal', () => {
  const inline = applyCitationLinks('`[citation:1]` and [citation:1]', {
    sources: ['https://example.com/a'],
    tooltip,
    missingTooltip,
  })
  assert.equal(inline, `\`[citation:1]\` and [1](<https://example.com/a#dsh-citation=1> "${tooltip}")`)

  const fenced = ['```md', '[citation:1]', '```', '[citation:1]'].join('\n')
  const out = applyCitationLinks(fenced, {
    sources: ['https://example.com/a'],
    tooltip,
    missingTooltip,
  })
  assert.equal(out, ['```md', '[citation:1]', '```', `[1](<https://example.com/a#dsh-citation=1> "${tooltip}")`].join('\n'))
})

test('rewrites a relative image to the authenticated file route', () => {
  assert.equal(
    rewriteLocalImages('![alt](img/pic.png)', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fimg%2Fpic.png>)',
  )
})

test('preserves an image title and normalizes an angle destination', () => {
  assert.equal(
    rewriteLocalImages('![alt](img/pic.png "Title")', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fimg%2Fpic.png> "Title")',
  )
  assert.equal(
    rewriteLocalImages('![alt](<img/pic.png>)', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fimg%2Fpic.png>)',
  )
})

test('accepts spaces, nested parentheses, and query/fragment suffixes', () => {
  assert.equal(
    rewriteLocalImages('![alt](my file.png)', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fmy%20file.png>)',
  )
  assert.equal(
    rewriteLocalImages('![alt](img/(1).png)', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fimg%2F(1).png>)',
  )
  assert.equal(
    rewriteLocalImages('![alt](img/pic.png?v=1#x)', '/w/doc.md', 'http://localhost/'),
    '![alt](<http://localhost/api/file?path=%2Fw%2Fimg%2Fpic.png>)',
  )
})

test('leaves external, data, unresolved, and fenced images untouched', () => {
  const cases = [
    '![alt](https://example.com/a.png)',
    '![alt](data:image/png;base64,abc)',
    '![alt](img/pic.png)',
  ]
  for (const source of cases) {
    assert.equal(
      rewriteLocalImages(source, source.startsWith('![alt](img') ? undefined : '/w/doc.md', 'http://localhost/'),
      source,
    )
  }
  const fenced = ['```md', '![alt](img/pic.png)', '```'].join('\n')
  assert.equal(rewriteLocalImages(fenced, '/w/doc.md', 'http://localhost/'), fenced)
})

test('leaves inline code and regular links untouched', () => {
  const source = '`![alt](img/pic.png)` and [text](img/pic.png)'
  assert.equal(rewriteLocalImages(source, '/w/doc.md', 'http://localhost/'), source)
})

test('rewrites DSH in-page links to the absolute marker scheme', () => {
  const out = rewriteDshAnchorLinks('[基础语法](#基础语法) and [mermaid](#mermaid-图表 "标题")')
  assert.equal(
    out,
    '[基础语法](<dsh-markdown-anchor://heading/%E5%9F%BA%E7%A1%80%E8%AF%AD%E6%B3%95>) and [mermaid](<dsh-markdown-anchor://heading/mermaid-%E5%9B%BE%E8%A1%A8> "标题")',
  )
  assert.equal(
    rewriteDshAnchorLinks('[x](<#基础语法>)'),
    '[x](<dsh-markdown-anchor://heading/%E5%9F%BA%E7%A1%80%E8%AF%AD%E6%B3%95>)',
  )
  assert.equal(
    rewriteDshAnchorLinks('[ref]: #基础语法 "标题"'),
    '[ref]: <dsh-markdown-anchor://heading/%E5%9F%BA%E7%A1%80%E8%AF%AD%E6%B3%95> "标题"',
  )
})

test('rewrites anchors and citations in CRLF documents', () => {
  const link = `[1](<https://example.com/a#dsh-citation=1> "${tooltip}")`
  assert.equal(
    applyCitationLinks('See [citation:1].\r\n', { sources: ['https://example.com/a'], tooltip, missingTooltip }),
    `See ${link}.\n`,
  )
  assert.equal(
    rewriteDshAnchorLinks('[ref]: #基础语法 "标题"\r\n'),
    '[ref]: <dsh-markdown-anchor://heading/%E5%9F%BA%E7%A1%80%E8%AF%AD%E6%B3%95> "标题"\n',
  )
})

test('leaves images, external links, and code literal in DSH anchor rewriting', () => {
  const cases = [
    '![alt](#基础语法)',
    '[external](https://example.com/#section)',
    '[relative](docs/a.md#section)',
    '`[x](#基础语法)`',
  ]
  for (const source of cases) {
    assert.equal(rewriteDshAnchorLinks(source), source)
  }
  const fenced = ['```md', '[x](#基础语法)', '```'].join('\n')
  assert.equal(rewriteDshAnchorLinks(fenced), fenced)
})

test('leaves citation syntax inside HTML attributes and raw-text elements alone', () => {
  const source = '<a title="[citation:1]">x [citation:1]</a> and <pre>[citation:1]</pre> [citation:1]'
  const out = applyCitationLinks(source, {
    sources: ['https://example.com/a'],
    tooltip,
    missingTooltip,
  })
  const link = `[1](<https://example.com/a#dsh-citation=1> "${tooltip}")`
  assert.equal(out, `<a title="[citation:1]">x ${link}</a> and <pre>[citation:1]</pre> ${link}`)
})

test('leaves anchor links inside HTML attributes alone while rewriting visible text', () => {
  const source = '<a title="[x](#s)">[y](#t)</a> and [z](#u)'
  assert.equal(
    rewriteDshAnchorLinks(source),
    '<a title="[x](#s)">[y](<dsh-markdown-anchor://heading/t>)</a> and [z](<dsh-markdown-anchor://heading/u>)',
  )
})

test('leaves local image syntax inside raw pre/code alone', () => {
  const source = '<pre>![a](img/a.png)</pre> ![b](img/b.png)'
  assert.equal(
    rewriteLocalImages(source, '/w/doc.md', 'http://localhost/'),
    '<pre>![a](img/a.png)</pre> ![b](<http://localhost/api/file?path=%2Fw%2Fimg%2Fb.png>)',
  )
})
