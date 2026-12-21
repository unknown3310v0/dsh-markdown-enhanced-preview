import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dshAnchorDestination,
  dshAnchorHash,
  findHeadingIndexByHash,
  normalizeAnchorText,
  pickActiveHeadingIndex,
  TOC_ACTIVE_THRESHOLD,
} from '../src/client/toc'

test('pickActiveHeadingIndex follows the reference 100px threshold', () => {
  assert.equal(TOC_ACTIVE_THRESHOLD, 100)
  assert.equal(pickActiveHeadingIndex([]), -1)
  assert.equal(pickActiveHeadingIndex([-200, 50, 120]), 1)
  assert.equal(pickActiveHeadingIndex([-60, 40, 80]), 2)
  assert.equal(pickActiveHeadingIndex([120, 200]), 0)
  assert.equal(pickActiveHeadingIndex([-10, 100, 101], { threshold: 100 }), 1)
  assert.equal(pickActiveHeadingIndex([-10, 100], { threshold: 50 }), 0)
})

test('pickActiveHeadingIndex handles the scroll bottom and missing headings', () => {
  assert.equal(pickActiveHeadingIndex([-200, 50, 300], { atBottom: true }), 2)
  assert.equal(pickActiveHeadingIndex([-200, Number.NaN, 50]), 2)
  assert.equal(pickActiveHeadingIndex([Number.NaN], { atBottom: true }), -1)
})

test('normalizeAnchorText matches the editor outline normalization', () => {
  assert.equal(normalizeAnchorText(' Mermaid 图表 '), 'mermaid-图表')
  assert.equal(normalizeAnchorText('## 基础语法'), '基础语法')
})

test('findHeadingIndexByHash resolves Chinese, encoded and slug anchors', () => {
  const titles = ['基础语法', 'Mermaid 图表', '引用与分割线']
  assert.equal(findHeadingIndexByHash('#基础语法', titles), 0)
  assert.equal(findHeadingIndexByHash('#mermaid-图表', titles), 1)
  assert.equal(findHeadingIndexByHash('#mermaid%20图表', titles), 1)
  assert.equal(findHeadingIndexByHash('#%E5%9F%BA%E7%A1%80%E8%AF%AD%E6%B3%95', titles), 0)
  assert.equal(findHeadingIndexByHash('#不存在', titles), -1)
  assert.equal(findHeadingIndexByHash('#', titles), -1)
  assert.equal(findHeadingIndexByHash('#基础语法', ['基础语法', '基础语法']), 0)
})

test('DSH anchor markers round-trip fragments as absolute URLs', () => {
  const href = dshAnchorDestination('Mermaid 图表')
  assert.match(href, /^dsh-markdown-anchor:\/\/heading\//u)
  assert.equal(new URL(href).protocol, 'dsh-markdown-anchor:')
  assert.equal(dshAnchorHash(href), '#Mermaid 图表')
  assert.equal(dshAnchorHash('https://example.com'), null)
})
