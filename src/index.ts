/**
 * Host half: declares the plugin identity and exposes a same-origin fallback
 * route for `mermaid/dist/mermaid.min.js` so Mermaid diagrams work out of the
 * box even without a separate diagram plugin. The script is read from
 * `node_modules` lazily on first request, keeping the git repo, npm tarball
 * and client bundle small.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'

export const name = 'dsh-markdown-enhanced-preview'
export const MERMAID_ROUTE_PATH = '/dsh-markdown-enhanced-preview/vendor/mermaid.js'

type CachedAsset = {
  raw: Buffer
  gzipped: Buffer
  etag: string
}

let cachedAsset: Promise<CachedAsset> | null = null

function resolveMermaidFile(): string {
  const require = createRequire(import.meta.url)
  return require.resolve('mermaid/dist/mermaid.min.js')
}

function loadMermaidAsset(filePath?: string): Promise<CachedAsset> {
  const loader = async (): Promise<CachedAsset> => {
    const raw = await readFile(filePath ?? resolveMermaidFile())
    const gzipped = gzipSync(raw)
    const etag = `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`
    return { raw, gzipped, etag }
  }
  if (filePath !== undefined) return loader()
  if (cachedAsset === null) {
    cachedAsset = loader().catch((error) => {
      cachedAsset = null
      throw error
    })
  }
  return cachedAsset
}

function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) return false
  return header.split(',').some((candidate) => {
    const value = candidate.trim().replace(/^W\//u, '')
    return value === '*' || value === etag
  })
}

function acceptsGzip(header: string | undefined): boolean {
  return typeof header === 'string' && /\bgzip\b/iu.test(header)
}

export async function serveMermaidAsset(
  req: IncomingMessage,
  res: ServerResponse,
  filePath?: string,
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405)
    res.end()
    return
  }

  let asset: CachedAsset
  try {
    asset = await loadMermaidAsset(filePath)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Mermaid asset not found')
    return
  }

  const headers: Record<string, string | number> = {
    'content-type': 'text/javascript; charset=utf-8',
    'cache-control': 'public, max-age=86400',
    vary: 'Accept-Encoding',
    etag: asset.etag,
  }

  if (etagMatches(req.headers['if-none-match'], asset.etag)) {
    res.writeHead(304, headers)
    res.end()
    return
  }

  const useGzip = acceptsGzip(req.headers['accept-encoding'])
  const body = useGzip ? asset.gzipped : asset.raw
  if (useGzip) headers['content-encoding'] = 'gzip'
  headers['content-length'] = body.length

  res.writeHead(200, headers)
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  res.end(body)
}

type WebServerLike = {
  register: (route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }) => () => void
}

type HostContext = {
  inject?: (services: string[], callback: (ctx: HostContext) => void) => void
  reflect?: { get?: (name: string) => WebServerLike | undefined }
  effect?: (fn: () => void | (() => void), label?: string) => void
  webServer?: WebServerLike
}

function resolveWebServer(ctx: HostContext): WebServerLike | undefined {
  // The service is exposed directly by current Cordis contexts; the reflected
  // lookup remains as a fallback for older DSH releases.
  return ctx.webServer ?? ctx.reflect?.get?.('webServer')
}

function registerMermaidRoute(webCtx: HostContext, resolved?: WebServerLike): boolean {
  const webServer = resolved ?? resolveWebServer(webCtx)
  if (webServer === undefined) return false
  const mount = (): (() => void) => webServer.register({
    kind: 'exact',
    path: MERMAID_ROUTE_PATH,
    handler: (req, res) => serveMermaidAsset(req, res),
  })
  if (typeof webCtx.effect === 'function') {
    webCtx.effect(mount, 'markdown-preview: mermaid asset route')
    return true
  }
  mount()
  return true
}

export function apply(ctx: HostContext): void {
  console.log('[dsh-markdown-enhanced-preview] host half loaded')
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (webCtx) => {
      registerMermaidRoute(webCtx)
    })
    return
  }
  // Older hosts may expose the service directly without an inject helper.
  registerMermaidRoute(ctx, resolveWebServer(ctx))
}
