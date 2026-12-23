import assert from 'node:assert/strict'
import test from 'node:test'
import {
  loadPrimitives,
  providerSupportsRenderCode,
  resolvePrimitives,
  type HostPrimitivesModule,
} from '../src/client/primitives'

function oldProvider({ children }: { children?: unknown }): unknown {
  return children
}

function newProvider({ children, renderCode }: { children?: unknown; renderCode?: unknown }): unknown {
  return renderCode === undefined ? children : children
}

const markdownText = { $$typeof: Symbol.for('react.memo') }
const fenceCodeBlock = function FenceCodeBlock(): null { return null }
const fenceMathBlock = function FenceMathBlock(): null { return null }

test('detects the renderCode delegate from old and new provider shapes', () => {
  assert.equal(providerSupportsRenderCode(oldProvider), false)
  assert.equal(providerSupportsRenderCode(newProvider), true)
  assert.equal(providerSupportsRenderCode({}), false)
  assert.equal(providerSupportsRenderCode(null), false)
})

test('rejects DSH 0.2.0/0.2.1 primitives without fence delegation', () => {
  const found: HostPrimitivesModule = {
    MarkdownText: markdownText,
    MarkdownDelegateProvider: oldProvider,
    MenuSurface: function MenuSurface(): null { return null },
  }
  assert.equal(resolvePrimitives(found), null)
})

test('accepts primitives with fence blocks or a renderCode provider', () => {
  const withFenceBlocks = resolvePrimitives({
    MarkdownText: markdownText,
    MarkdownDelegateProvider: oldProvider,
    FenceCodeBlock: fenceCodeBlock,
  })
  assert.ok(withFenceBlocks !== null)
  assert.equal(withFenceBlocks?.FenceCodeBlock, fenceCodeBlock)
  assert.equal(withFenceBlocks?.FenceMathBlock, undefined)

  const withRenderCode = resolvePrimitives({
    MarkdownText: markdownText,
    MarkdownDelegateProvider: newProvider,
    FenceMathBlock: fenceMathBlock,
  })
  assert.ok(withRenderCode !== null)
  assert.equal(withRenderCode?.FenceMathBlock, fenceMathBlock)
  assert.equal(withRenderCode?.FenceCodeBlock, undefined)
})

test('keeps optional menu primitives while requiring the Markdown renderer', () => {
  assert.equal(resolvePrimitives({ MarkdownDelegateProvider: oldProvider, FenceCodeBlock: fenceCodeBlock }), null)
  assert.equal(resolvePrimitives({ MarkdownText: markdownText, FenceCodeBlock: fenceCodeBlock }), null)
  const resolved = resolvePrimitives({
    MarkdownText: markdownText,
    MarkdownDelegateProvider: oldProvider,
    FenceCodeBlock: fenceCodeBlock,
    MenuSurface: function MenuSurface(): null { return null },
    SegmentedControl: function SegmentedControl(): null { return null },
  })
  assert.ok(resolved !== null)
  assert.equal(typeof resolved?.MenuSurface, 'function')
  assert.equal(typeof resolved?.SegmentedControl, 'function')
})

test('falls back from the package root specifier to /client', () => {
  const seen: string[] = []
  const loaded = loadPrimitives((id) => {
    seen.push(id)
    if (id === '@deepseek-ai/dsh-client-ui-primitives') throw new Error('not in table')
    return {
      MarkdownText: markdownText,
      MarkdownDelegateProvider: newProvider,
      FenceCodeBlock: fenceCodeBlock,
    }
  })
  assert.deepEqual(seen, [
    '@deepseek-ai/dsh-client-ui-primitives',
    '@deepseek-ai/dsh-client-ui-primitives/client',
  ])
  assert.ok(loaded.primitives !== null)
  assert.equal(loaded.failure, null)
})

test('reports fence delegation as the reason an old root module is rejected', () => {
  const loaded = loadPrimitives((id) => {
    if (id === '@deepseek-ai/dsh-client-ui-primitives') {
      return { MarkdownText: markdownText, MarkdownDelegateProvider: oldProvider }
    }
    throw new Error('no /client export')
  })
  assert.equal(loaded.primitives, null)
  assert.equal(loaded.failure, 'MarkdownText fence delegation is unavailable')
})
