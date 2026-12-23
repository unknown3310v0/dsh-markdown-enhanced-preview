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
import { parseHtmlTagAt } from './dshHtml'

const TRANSFORM_SKIP_HTML_TAGS = new Set([
  'code', 'iframe', 'noembed', 'noframes', 'pre', 'script', 'style', 'textarea', 'title', 'xmp',
])

function findLineClosingTag(line: string, tag: string, from: number): number {
  const pattern = new RegExp(`</${tag}(?=[\\s/>])[^>]*>`, 'giu')
  pattern.lastIndex = from
  const match = pattern.exec(line)
  return match === null ? -1 : match.index + match[0].length
}

function findLineBacktickRun(line: string, start: number, length: number): number {
  let cursor = start
  while (cursor < line.length) {
    const found = line.indexOf('`', cursor)
    if (found === -1) return -1
    let run = 1
    while (line[found + run] === '`') run += 1
    if (run === length) return found
    cursor = found + run
  }
  return -1
}

/**
 * Apply a line-aware source transform outside fenced/inline code, raw HTML
 * tags, raw-text elements (`pre`, `code`, `script`, ...) and HTML comments.
 * HTML tag names/attributes stay byte-for-byte intact while Markdown text
 * between elements is still transformed.
 */
function mapOutsideMarkdownCodeAndHtml(
  text: string,
  fn: (segment: string, atLineStart: boolean) => string,
): string {
  const lines = text.replace(/\r\n?/gu, '\n').split('\n')
  const out: string[] = []
  let fence: { readonly character: string; readonly length: number } | null = null
  let rawTag: string | null = null

  const processLine = (line: string, allowLineStart: boolean): { output: string; openRaw: string | null } => {
    let output = ''
    let plainStart = 0
    let cursor = 0
    let openRaw: string | null = null

    const flush = (end: number): void => {
      if (end <= plainStart) return
      output += fn(line.slice(plainStart, end), allowLineStart && plainStart === 0)
    }

    while (cursor < line.length) {
      const character = line[cursor]
      if (character === '\\') {
        cursor += Math.min(2, line.length - cursor)
        continue
      }
      if (character === '`') {
        let run = 1
        while (line[cursor + run] === '`') run += 1
        const close = findLineBacktickRun(line, cursor + run, run)
        if (close !== -1) {
          flush(cursor)
          const end = close + run
          output += line.slice(cursor, end)
          cursor = end
          plainStart = cursor
          continue
        }
        cursor += run
        continue
      }
      if (character === '<') {
        const token = parseHtmlTagAt(line, cursor)
        if (token !== null) {
          flush(cursor)
          if (token.kind === 'open' && TRANSFORM_SKIP_HTML_TAGS.has(token.tag)) {
            const closeEnd = findLineClosingTag(line, token.tag, token.end)
            if (closeEnd !== -1) {
              output += line.slice(cursor, closeEnd)
              cursor = closeEnd
              plainStart = cursor
              continue
            }
            output += line.slice(cursor)
            openRaw = token.tag
            cursor = line.length
            plainStart = cursor
            break
          }
          output += line.slice(cursor, token.end)
          cursor = token.end
          plainStart = cursor
          continue
        }
        cursor += 1
        continue
      }
      cursor += 1
    }
    flush(line.length)
    return { output, openRaw }
  }

  for (const line of lines) {
    if (rawTag !== null) {
      const closeEnd = findLineClosingTag(line, rawTag, 0)
      if (closeEnd === -1) {
        out.push(line)
        continue
      }
      rawTag = null
      const prefix = line.slice(0, closeEnd)
      const suffix = line.slice(closeEnd)
      if (suffix === '') {
        out.push(prefix)
        continue
      }
      const processed = processLine(suffix, false)
      rawTag = processed.openRaw
      out.push(prefix + processed.output)
      continue
    }

    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/u.exec(line)
    if (fence === null) {
      if (marker !== null) {
        fence = { character: marker[1][0], length: marker[1].length }
        out.push(line)
        continue
      }
    } else {
      if (marker !== null && marker[1][0] === fence.character
        && marker[1].length >= fence.length && marker[2].trim() === '') {
        fence = null
      }
      out.push(line)
      continue
    }

    const processed = processLine(line, true)
    rawTag = processed.openRaw
    out.push(processed.output)
  }
  return out.join('\n')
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
  return mapOutsideMarkdownCodeAndHtml(text, (segment) => {
    if (!segment.includes('[citation:')) return segment
    return segment.replace(/\[citation:(\d+)\]/gu, (matched, digits: string) => {
      const index = Number(digits)
      const source = sources[index - 1]
      const title = source === undefined ? missingTooltip : tooltip
      const destination = citationDestination(source, index)
      return `[${digits}](<${escapeDestination(destination)}> "${escapeTitle(title)}")`
    })
  })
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
  return mapOutsideMarkdownCodeAndHtml(text, (segment, atLineStart) => {
    if (atLineStart) {
      const definition = rewriteDshAnchorDefinition(segment)
      if (definition !== segment) return definition
    }
    return rewriteInlineDshAnchorLinks(segment)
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
  return mapOutsideMarkdownCodeAndHtml(
    text,
    segment => (segment.includes('![') ? rewriteImageSegment(segment, documentPath, baseUri) : segment),
  )
}
