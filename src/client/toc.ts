/**
 * Pick the table-of-contents entry for the section currently at the top of the
 * host document scroller.
 *
 * Mirrors the `dsh-markdown-editor` outline logic: a heading counts as active
 * once its top is within 100px of the scroller top. At the end of a scroll
 * container the last heading may never reach that line, so the bottom state
 * selects the last connected heading instead.
 */
export const TOC_ACTIVE_THRESHOLD = 100

export function pickActiveHeadingIndex(
  tops: readonly number[],
  options: { threshold?: number; atBottom?: boolean } = {},
): number {
  if (tops.length === 0) return -1

  if (options.atBottom === true) {
    for (let index = tops.length - 1; index >= 0; index -= 1) {
      const top = tops[index]
      if (top !== undefined && Number.isFinite(top)) return index
    }
    return -1
  }

  const threshold = options.threshold ?? TOC_ACTIVE_THRESHOLD
  let active = 0
  for (let index = 0; index < tops.length; index += 1) {
    const top = tops[index]
    if (top === undefined || Number.isNaN(top)) continue
    if (top <= threshold) active = index
    else break
  }
  return active
}

/** Normalize heading text and URL fragments the same way the editor outline does. */
export function normalizeAnchorText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^#+\s*/u, '')
    .replace(/\s+/gu, '-')
}

/**
 * Resolve a same-document `#...` link against heading titles. Returns the
 * matching heading index or -1. Mirrors the markdown-editor hash-anchor lookup:
 * URL-decode first, normalize title text, and tolerate a slug/space mismatch.
 */
export function findHeadingIndexByHash(hash: string, headings: readonly string[]): number {
  const raw = hash.replace(/^#/u, '').trim()
  if (raw === '') return -1

  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // Keep the raw fragment when it contains malformed percent escapes.
  }

  const normalized = normalizeAnchorText(decoded)
  for (let index = 0; index < headings.length; index += 1) {
    const title = headings[index]
    if (title === undefined) continue
    const candidate = normalizeAnchorText(title)
    if (candidate === normalized || candidate === normalized.replace(/-/gu, ' ')) return index
  }
  return -1
}

/**
 * DSH's MarkdownText strips relative destinations (including `#heading`) in
 * `sanitizeUrl`. DSH rendering therefore receives these absolute marker URLs
 * instead, and the click handler maps them back to a heading.
 */
export const DSH_ANCHOR_PREFIX = 'dsh-markdown-anchor://heading/'

export function dshAnchorDestination(fragment: string): string {
  return `${DSH_ANCHOR_PREFIX}${encodeURIComponent(fragment.replace(/^#/u, '').trim())}`
}

export function dshAnchorHash(href: string): string | null {
  if (!href.startsWith(DSH_ANCHOR_PREFIX)) return null
  const encoded = href.slice(DSH_ANCHOR_PREFIX.length)
  if (encoded === '') return null
  try {
    return `#${decodeURIComponent(encoded)}`
  } catch {
    return null
  }
}
