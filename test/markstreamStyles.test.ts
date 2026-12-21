import assert from 'node:assert/strict'
import test from 'node:test'
import { CSS } from '../src/client/styles'

test('markstream typography is bound to the host markdown tokens', () => {
  assert.match(CSS, /--ms-text-body:\s*var\(--dsw-font-markdown-base-font-size/u)
  assert.match(CSS, /--ms-leading-body:\s*var\(--dsw-font-markdown-base-line-height/u)
  assert.match(CSS, /--ms-text-h1:\s*var\(--dsw-font-markdown-h1-font-size/u)
  assert.match(CSS, /--ms-font-sans:\s*var\(--dsw-font-family/u)
  assert.match(CSS, /--ms-font-mono:\s*var\(--dsw-font-markdown-code-font-family/u)
  assert.match(CSS, /\.mep-document \.markstream-vue h1 \{ font: var\(--dsw-font-markdown-h1\); \}/u)
  assert.doesNotMatch(CSS, /font-size: 1\.8em/u)
})

test('TOC layers sit above the sticky code headers', () => {
  assert.match(CSS, /\.mep-toc-bar \{[^}]*z-index: 60;/su)
  assert.match(CSS, /\.mep-toc-panel \{[^}]*z-index: 61;/su)
})
