/**
 * Access to the host's Markdown renderer.
 *
 * The document preview wants the exact DSH `MarkdownText` renderer so the
 * "DSH" engine matches the product, while enhancements are layered through its
 * public `MarkdownDelegateProvider` / `renderCode` hook. `dsh-client-ui-primitives`
 * is an `immediately` client module, so the module table already holds it; the
 * request is made lazily and inside try/catch so a changed or reduced export
 * surface makes the panel fall back to markstream-vue rather than blank.
 */

type Primitives = {
  MarkdownText: unknown
  MarkdownDelegateProvider: unknown
  FenceCodeBlock: unknown
  FenceMathBlock: unknown
  MenuSurface?: unknown
  SegmentedControl?: unknown
}

declare const require: ((id: string) => unknown) | undefined

let cached: Primitives | null = null
let attempted = false
let failure: string | null = null

export function getPrimitives(): Primitives | null {
  if (attempted) return cached
  attempted = true
  try {
    const loader = typeof require === 'function' ? require : undefined
    if (loader === undefined) throw new Error('require is unavailable')
    const found = loader('@deepseek-ai/dsh-client-ui-primitives') as Partial<Primitives> | null | undefined
    if (found === null || found === undefined
      || found.MarkdownText === undefined
      || found.MarkdownDelegateProvider === undefined
      || found.FenceCodeBlock === undefined
      || found.FenceMathBlock === undefined) {
      throw new Error('MarkdownText exports are incomplete')
    }
    cached = {
      MarkdownText: found.MarkdownText,
      MarkdownDelegateProvider: found.MarkdownDelegateProvider,
      FenceCodeBlock: found.FenceCodeBlock,
      FenceMathBlock: found.FenceMathBlock,
      MenuSurface: found.MenuSurface,
      SegmentedControl: found.SegmentedControl,
    }
    return cached
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
    cached = null
    return null
  }
}

export function getPrimitivesFailure(): string | null {
  return failure
}
