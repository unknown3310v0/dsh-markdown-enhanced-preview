import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { apply, MERMAID_ROUTE_PATH, serveMermaidAsset } from '../src/index'

function mockReq(method: string, headers: Record<string, string> = {}): IncomingMessage {
  return { method, headers, url: MERMAID_ROUTE_PATH } as unknown as IncomingMessage
}

function mockRes() {
  let status = 0
  let headers: Record<string, string | number> = {}
  const chunks: Buffer[] = []
  const res = {
    writeHead(code: number, hdrs?: Record<string, string | number>) {
      status = code
      if (hdrs) headers = { ...headers, ...hdrs }
      return res
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      return res
    },
  } as unknown as ServerResponse
  return {
    res,
    get status() { return status },
    get headers() { return headers },
    get body() { return Buffer.concat(chunks) },
  }
}

test('serveMermaidAsset serves raw, gzipped, 304, HEAD, and rejects non-GET', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mep-mermaid-test-'))
  const file = join(dir, 'mermaid.min.js')
  const sample = 'globalThis.mermaid = { initialize() {}, render() {} };'
  writeFileSync(file, sample, 'utf8')
  try {
    // Raw GET
    const raw = mockRes()
    await serveMermaidAsset(mockReq('GET'), raw.res, file)
    assert.equal(raw.status, 200)
    assert.equal(raw.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.equal(raw.headers['content-encoding'], undefined)
    assert.equal(raw.body.toString('utf8'), sample)
    const etag = String(raw.headers.etag)
    assert.ok(etag.length > 2)

    // Gzip GET
    const gz = mockRes()
    await serveMermaidAsset(mockReq('GET', { 'accept-encoding': 'gzip, deflate' }), gz.res, file)
    assert.equal(gz.status, 200)
    assert.equal(gz.headers['content-encoding'], 'gzip')
    assert.equal(gunzipSync(gz.body).toString('utf8'), sample)

    // Conditional 304
    const notMod = mockRes()
    await serveMermaidAsset(mockReq('GET', { 'if-none-match': etag }), notMod.res, file)
    assert.equal(notMod.status, 304)
    assert.equal(notMod.body.length, 0)

    // HEAD
    const head = mockRes()
    await serveMermaidAsset(mockReq('HEAD'), head.res, file)
    assert.equal(head.status, 200)
    assert.equal(head.body.length, 0)
    assert.equal(head.headers['content-length'], Buffer.byteLength(sample))

    // Method not allowed
    const post = mockRes()
    await serveMermaidAsset(mockReq('POST'), post.res, file)
    assert.equal(post.status, 405)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('apply registers an exact Mermaid route through webServer and cleans it up', async () => {
  type RegisteredRoute = {
    kind: string
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }
  const cleanups: Array<() => void> = []
  let injected: string[] | undefined
  let registered: RegisteredRoute | undefined
  let disposed = false
  const webServer = {
    register(route: RegisteredRoute): () => void {
      registered = route
      return () => { disposed = true }
    },
  }
  const webCtx = {
    reflect: { get: (name: string) => (name === 'webServer' ? webServer : undefined) },
    effect: (fn: () => void | (() => void)): void => {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
  }
  const ctx = {
    inject(services: string[], callback: (ctx: typeof webCtx) => void) {
      injected = services
      callback(webCtx)
    },
  }

  apply(ctx as unknown as Parameters<typeof apply>[0])

  assert.deepEqual(injected, ['webServer'])
  assert.equal(registered?.kind, 'exact')
  assert.equal(registered?.path, MERMAID_ROUTE_PATH)
  assert.equal(typeof registered?.handler, 'function')
  assert.equal(cleanups.length, 1)

  const post = mockRes()
  await registered!.handler(mockReq('POST'), post.res)
  assert.equal(post.status, 405)

  cleanups[0]?.()
  assert.equal(disposed, true)
})

test('serveMermaidAsset resolves the installed Mermaid runtime', async () => {
  const response = mockRes()
  await serveMermaidAsset(mockReq('GET'), response.res)
  assert.equal(response.status, 200)
  assert.equal(response.headers['content-type'], 'text/javascript; charset=utf-8')
  assert.equal(response.headers['content-length'], response.body.length)
  assert.ok(response.body.length > 100_000)
  assert.match(response.body.toString('utf8'), /mermaid/u)
})

test('apply registers through a directly exposed webServer service', () => {
  type RegisteredRoute = { kind: string; path: string; handler: unknown }
  let registered: RegisteredRoute | undefined
  const cleanups: Array<() => void> = []
  const webCtx = {
    webServer: {
      register(route: RegisteredRoute): () => void {
        registered = route
        return () => {}
      },
    },
    effect(fn: () => void | (() => void)): void {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
  }
  apply({
    inject(_services: string[], callback: (ctx: typeof webCtx) => void): void {
      callback(webCtx)
    },
  } as unknown as Parameters<typeof apply>[0])
  assert.equal(registered?.kind, 'exact')
  assert.equal(registered?.path, MERMAID_ROUTE_PATH)
  assert.equal(cleanups.length, 1)
})
