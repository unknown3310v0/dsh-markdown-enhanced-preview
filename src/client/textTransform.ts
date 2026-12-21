/**
 * Pure Markdown-source transformations used before handing a document to a
 * renderer.
 *
 * Citations become ordinary Markdown links on a unique marker. This keeps them
 * inside React's normal reconciliation (no DOM post-processing), lets both
 * renderers display them, and keeps the original document untouched. Local
 * image paths are rewritten for markstream-vue, which has no path-image hook.
 */
import { markdownImageUrl } from './markdownImageUrl'
import { dshAnchorDestination } from './toc'

function mapLinesOutsideFences(text: string, fn: (line: string) => string): string {
  const lines = text.split('\n')
  let fence: string | null = null
  const out: string[] = []
  for (const line of lines) {
    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/u.exec(line)
    if (marker !== null) {
      if (fence === null) {
        fence = marker[1]
        out.push(line)
        continue
      }
      if (marker[1][0] === fence[0] && marker[1].length >= fence.length && marker[2].trim() === '') {
        fence = null
        out.push(line)
        continue
      }
    }
    if (fence !== null) {
      out.push(line)
      continue
    }
    out.push(fn(line))
  }
  return out.join('\n')
}

function mapOutsideInlineCode(line: string, fn: (segment: string) => string): string {
  return line
    .split(/(`+[^`\n]*`+)/g)
    .map(part => (part.startsWith('`') ? part : fn(part)))
    .join('')
}

function escapeTitle(title: string): string {
  return title.replace(/\\/gu, '\\\\').replace(/"/gu, '\\"')
}

function escapeDestination(url: string): string {
  return url.replace(/[<>\s]/gu, (character) => {
    if (character === ' ') return '%20'
    return encodeURIComponent(character)
  })
}

function citationDestination(source: string | undefined, index: number): string {
  const marker = `dsh-citation=${index}`
  if (source === undefined || source === '') {
    return `https://dsh-citation.invalid/${index}#${marker}`
  }
  // The marker lives in the fragment so the real source still opens when a
  // modifier click bypasses our click handler; strip a previous marker first.
  const base = source.replace(/([#&])dsh-citation=\d+$/u, '')
  return base.includes('#') ? `${base}&${marker}` : `${base}#${marker}`
}

export interface CitationOptions {
  readonly sources: readonly string[]
  readonly tooltip: string
  readonly missingTooltip: string
}

/**
 * Replace `[citation:N]` with a Markdown link such as
 * `[N](<https://source#dsh-citation=N> "tooltip")`. Fenced and inline code is
 * left untouched, so examples that show citation syntax stay literal.
 */
export function applyCitationLinks(text: string, options: CitationOptions): string {
  const { sources, tooltip, missingTooltip } = options
  return mapLinesOutsideFences(text, line => mapOutsideInlineCode(line, (segment) => {
    if (!segment.includes('[citation:')) return segment
    return segment.replace(/\[citation:(\d+)\]/gu, (matched, digits: string) => {
      const index = Number(digits)
      const source = sources[index - 1]
      const title = source === undefined ? missingTooltip : tooltip
      const destination = citationDestination(source, index)
      return `[${digits}](<${escapeDestination(destination)}> "${escapeTitle(title)}")`
    })
  }))
}

function rewriteInlineDshAnchorLinks(segment: string): string {
  return segment.replace(
    /(?<!!)\[((?:\\.|[^\]])+)\]\(\s*(?:<#([^>\s]+)>|#([^\s)"']+))(\s+(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'))?\s*\)/gu,
    (match, label: string, angle: string | undefined, raw: string | undefined, title: string | undefined) => {
      const fragment = angle ?? raw ?? ''
      if (fragment === '') return match
      return `[${label}](<${dshAnchorDestination(fragment)}>${title ?? ''})`
    },
  )
}

function rewriteDshAnchorDefinition(line: string): string {
  return line.replace(
    /^(\s{0,3}\[[^\]]+\]:\s*)(?:<#([^>\s]+)>|#([^\s"'()]+))(\s+.*)?$/u,
    (match, prefix: string, angle: string | undefined, raw: string | undefined, suffix: string | undefined) => {
      const fragment = angle ?? raw ?? ''
      if (fragment === '') return match
      return `${prefix}<${dshAnchorDestination(fragment)}>${suffix ?? ''}`
    },
  )
}

/**
 * DSH MarkdownText removes relative `#heading` anchors before rendering, so
 * inline links and reference definitions are rewritten to an absolute marker
 * URL that the host accepts. markstream-vue keeps the original anchors.
 */
export function rewriteDshAnchorLinks(text: string): string {
  return mapLinesOutsideFences(text, (line) => {
    const definition = rewriteDshAnchorDefinition(line)
    if (definition !== line) return definition
    return mapOutsideInlineCode(line, rewriteInlineDshAnchorLinks)
  })
}

function splitImageInner(inner: string): { destination: string; title: string } {
  const trimmed = inner.trim()
  if (trimmed.startsWith('<')) {
    const close = trimmed.indexOf('>')
    if (close !== -1) {
      return { destination: trimmed.slice(1, close), title: trimmed.slice(close + 1).trim() }
    }
  }
  // An optional quoted title after whitespace. Parenthesized titles are left
  // alone so paths such as `image (1).png` are not split into a false title.
  const titleMatch = /^(.*?)(\s+(?:"[^"]*"|'[^']*'))\s*$/u.exec(trimmed)
  if (titleMatch !== null && titleMatch[1].trim() !== '') {
    return { destination: titleMatch[1].trim(), title: titleMatch[2].trim() }
  }
  return { destination: trimmed, title: '' }
}

function rewriteImageSegment(segment: string, documentPath: string | undefined, baseUri: string): string {
  let out = ''
  let index = 0
  while (index < segment.length) {
    const start = segment.indexOf('![', index)
    if (start === -1) {
      out += segment.slice(index)
      break
    }
    const altEnd = segment.indexOf(']', start + 2)
    if (altEnd === -1) {
      out += segment.slice(index)
      break
    }
    if (segment[altEnd + 1] !== '(') {
      out += segment.slice(index, altEnd + 1)
      index = altEnd + 1
      continue
    }

    // Scan to the matching close parenthesis while respecting angle-bracket
    // destinations, quoted titles and nested parentheses in the path.
    let cursor = altEnd + 2
    let depth = 0
    let inAngle = false
    let quote: string | null = null
    for (; cursor < segment.length; cursor++) {
      const character = segment[cursor]
      if (inAngle) {
        if (character === '>') inAngle = false
        continue
      }
      if (quote !== null) {
        if (character === quote) quote = null
        continue
      }
      if (character === '<') {
        inAngle = true
        continue
      }
      if (character === '"' || character === "'") {
        quote = character
        continue
      }
      if (character === '(') {
        depth++
        continue
      }
      if (character === ')') {
        if (depth === 0) break
        depth--
      }
    }
    if (cursor >= segment.length) {
      out += segment.slice(index)
      break
    }

    const alt = segment.slice(start + 2, altEnd)
    const { destination, title } = splitImageInner(segment.slice(altEnd + 2, cursor))
    const resolved = markdownImageUrl(baseUri, documentPath, destination)
    if (resolved === undefined) {
      out += segment.slice(index, cursor + 1)
    } else {
      const titlePart = title === '' ? '' : ` ${title}`
      out += segment.slice(index, start) + `![${alt}](<${resolved}>${titlePart})`
    }
    index = cursor + 1
  }
  return out
}

/**
 * Rewrite local image destinations to authenticated `/api/file` URLs for
 * renderers without a path-image hook. HTTP(S), data and blob destinations are
 * left alone. Destinations that cannot be resolved stay exactly as authored.
 * Bare-space local paths and parenthesized paths are accepted, matching the
 * host Markdown renderer's local-image recovery.
 */
export function rewriteLocalImages(
  text: string,
  documentPath: string | undefined,
  baseUri: string,
): string {
  return mapLinesOutsideFences(text, line => mapOutsideInlineCode(
    line,
    segment => (segment.includes('![') ? rewriteImageSegment(segment, documentPath, baseUri) : segment),
  ))
}
