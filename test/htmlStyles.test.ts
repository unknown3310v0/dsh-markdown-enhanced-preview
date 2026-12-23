import assert from 'node:assert/strict'
import test from 'node:test'
import { CSS } from '../src/client/styles'

test('raw HTML details provide native collapsible styling with theme tokens', () => {
  assert.match(CSS, /\.mep-html-block \[data-mep-html="details"\] \{/u)
  assert.match(CSS, /\[data-mep-html="details"\]\[open\] > summary/u)
  assert.match(CSS, /--dsw-alias-bg-layer-1/u)
  assert.match(CSS, /\.mep-html-details-body/u)
})

test('inline HTML Markdown fragments are laid out inline', () => {
  assert.match(CSS, /\.mep-html-inline-md \{ display: inline; \}/u)
  assert.match(CSS, /\.mep-html-inline-md > div \{ display: inline; font: inherit; color: inherit; \}/u)
  assert.match(CSS, /\.mep-html-inline-md > div > p \{ display: inline; margin: 0; \}/u)
})

test('raw HTML typography uses markdown tokens instead of fixed sizes', () => {
  assert.match(CSS, /\[data-mep-html="h1"\] \{ font: var\(--dsw-font-markdown-h1\)/u)
  assert.match(CSS, /\[data-mep-html="pre"\]/u)
  assert.match(CSS, /\[data-mep-html="code"\]/u)
})

test('raw HTML tables use host table typography and a keyboard-focusable scroller', () => {
  assert.match(CSS, /\[data-mep-html="th"\] \{[^}]*font: var\(--dsw-font-markdown-table-head\);/su)
  assert.match(CSS, /\[data-mep-html="td"\] \{ font: var\(--dsw-font-markdown-table\); \}/u)
  assert.match(CSS, /\.mep-html-table-wrap:focus-visible \{/u)
})
