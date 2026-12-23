/**
 * Access to the host's Markdown renderer.
 *
 * The document preview wants the exact DSH `MarkdownText` renderer so the
 * "DSH" engine matches the product, while enhancements are layered through its
 * public `MarkdownDelegateProvider` / `renderCode` hook. That hook and the
 * optional `FenceCodeBlock` / `FenceMathBlock` exports arrived in DSH 0.2.2.
 * Older releases still expose `MarkdownText` and `MarkdownDelegateProvider`,
 * but without fence delegation this plugin must fall back to markstream-vue.
 *
 * Specifiers are resolved lazily from the browser module table. The package
 * root and the `/client` spelling are both tried so the lookup survives the
 * 0.2.3 dynamic-client-package migration and future export changes.
 */

export type HostPrimitivesModule = {
  MarkdownText?: unknown
  MarkdownDelegateProvider?: unknown
  FenceCodeBlock?: unknown
  FenceMathBlock?: unknown
  MenuSurface?: unknown
  SegmentedControl?: unknown
}

export type Primitives = {
  MarkdownText: unknown
  MarkdownDelegateProvider: unknown
  FenceCodeBlock?: unknown
  FenceMathBlock?: unknown
  MenuSurface?: unknown
  SegmentedControl?: unknown
}

export type PrimitivesLoad = {
  readonly primitives: Primitives | null
  readonly failure: string | null
}

const SPECIFIERS = [
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-primitives/client',
] as const

declare const require: ((id: string) => unknown) | undefined

let cached: Primitives | null = null
let attempted = false
let failure: string | null = null

function present(value: unknown): boolean {
  return value !== undefined && value !== null
}

/**
 * Whether a provider implementation forwards `renderCode`. DSH 0.2.0/0.2.1
 * expose only navigation callbacks; later versions add the fence delegate.
 * The Fence block exports are the primary signal, with the source probe kept
 * as a future-proof fallback if those primitives are renamed or removed.
 */
export function providerSupportsRenderCode(provider: unknown): boolean {
  if (typeof provider !== 'function') return false
  try {
    return Function.prototype.toString.call(provider).includes('renderCode')
  } catch {
    return false
  }
}

/** Validate one loaded primitives module without touching the module table. */
export function resolvePrimitives(found: HostPrimitivesModule | null | undefined): Primitives | null {
  if (found === null || found === undefined
    || !present(found.MarkdownText) || !present(found.MarkdownDelegateProvider)) {
    return null
  }
  const hasFenceBlocks = present(found.FenceCodeBlock) || present(found.FenceMathBlock)
  if (!hasFenceBlocks && !providerSupportsRenderCode(found.MarkdownDelegateProvider)) return null
  const resolved: Primitives = {
    MarkdownText: found.MarkdownText,
    MarkdownDelegateProvider: found.MarkdownDelegateProvider,
  }
  if (present(found.FenceCodeBlock)) resolved.FenceCodeBlock = found.FenceCodeBlock
  if (present(found.FenceMathBlock)) resolved.FenceMathBlock = found.FenceMathBlock
  if (present(found.MenuSurface)) resolved.MenuSurface = found.MenuSurface
  if (present(found.SegmentedControl)) resolved.SegmentedControl = found.SegmentedControl
  return resolved
}

function describeLoadFailure(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Resolve host primitives through an injected module loader. Tests use this
 * directly to cover the package-root -> `/client` fallback.
 */
export function loadPrimitives(loader: (id: string) => unknown): PrimitivesLoad {
  let loadFailure = 'MarkdownText exports are incomplete'
  let sawModule = false
  for (const specifier of SPECIFIERS) {
    let found: HostPrimitivesModule | null | undefined
    try {
      found = loader(specifier) as HostPrimitivesModule | null | undefined
    } catch (error) {
      // Keep a semantic failure from a module already found; otherwise retain
      // the loader error for diagnostics.
      if (!sawModule) loadFailure = describeLoadFailure(error)
      continue
    }
    if (!present(found)) {
      if (!sawModule) loadFailure = 'MarkdownText exports are incomplete'
      continue
    }
    sawModule = true
    const resolved = resolvePrimitives(found)
    if (resolved !== null) return { primitives: resolved, failure: null }
    const hasBaseExports = present(found.MarkdownText) && present(found.MarkdownDelegateProvider)
    loadFailure = hasBaseExports
      ? 'MarkdownText fence delegation is unavailable'
      : 'MarkdownText exports are incomplete'
  }
  return { primitives: null, failure: loadFailure }
}

export function getPrimitives(): Primitives | null {
  if (attempted) return cached
  attempted = true
  const loader = typeof require === 'function' ? require : undefined
  if (loader === undefined) {
    failure = 'require is unavailable'
    cached = null
    return null
  }
  const loaded = loadPrimitives(loader)
  cached = loaded.primitives
  failure = loaded.failure
  return cached
}

export function getPrimitivesFailure(): string | null {
  return failure
}
