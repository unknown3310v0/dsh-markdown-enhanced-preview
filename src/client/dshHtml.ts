/**
 * Raw-HTML support for the DSH renderer.
 *
 * The host `MarkdownText` deliberately treats raw HTML as literal text. This
 * module extracts real HTML regions from Markdown source and turns them into a
 * private fence that `DshEngine` renders with React elements. Fenced and inline
 * code stay untouched, and every tag, attribute and URL is checked against a
 * small allowlist before it reaches React.
 *
 * Everything here is a pure string transform/parser so the rules can be unit
 * tested without a browser.
 */

export const HTML_FENCE_LANG = 'mep-html'
export const HTML_FENCE_META = 'mep-html-internal'

/** Elements this renderer knows how to construct safely. */
export const ALLOWED_HTML_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'b', 'bdi', 'bdo', 'blockquote', 'br',
  'caption', 'center', 'cite', 'code', 'col', 'colgroup', 'data', 'dd', 'del',
  'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'i', 'img', 'ins',
  'kbd', 'li', 'main', 'mark', 'nav', 'ol', 'p', 'pre', 'q', 's', 'samp', 'section',
  'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul', 'var', 'wbr',
])

/** Elements that establish a block flow when they appear among mixed content. */
export const BLOCK_HTML_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'caption', 'center', 'colgroup',
  'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer', 'h1', 'h2',
  'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p',
  'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr',
  'ul',
])

export const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
])

/** Text inside these elements is literal HTML text, not Markdown. */
export const LITERAL_HTML_TAGS = new Set(['pre', 'code'])

/** Elements whose content is always inert in this read-only preview. */
export const DROP_CONTENT_HTML_TAGS = new Set([
  'audio', 'canvas', 'dialog', 'embed', 'iframe', 'math', 'noframes', 'noscript',
  'object', 'optgroup', 'option', 'script', 'select', 'style', 'svg', 'template',
  'textarea', 'title', 'video',
])

/** Unsupported wrappers whose tags are discarded but whose safe children remain. */
const STRIP_HTML_TAGS = new Set([
  'base', 'body', 'button', 'fieldset', 'form', 'frame', 'frameset', 'head', 'html',
  'input', 'label', 'legend', 'link', 'menu', 'meta', 'param', 'picture', 'portal',
  'search', 'source', 'track',
])

const GLOBAL_ATTRS = new Set(['class', 'dir', 'id', 'lang', 'title'])

const TAG_ATTRS: Readonly<Record<string, readonly string[]>> = {
  a: ['href', 'rel', 'target'],
  blockquote: ['cite'],
  caption: ['align'],
  col: ['span', 'width'],
  colgroup: ['span'],
  del: ['cite', 'datetime'],
  details: ['name', 'open'],
  div: ['align'],
  ins: ['cite', 'datetime'],
  img: ['alt', 'height', 'loading', 'src', 'width'],
  li: ['value'],
  ol: ['reversed', 'start', 'type'],
  p: ['align'],
  q: ['cite'],
  table: ['align', 'width'],
  td: ['align', 'colspan', 'headers', 'height', 'rowspan', 'scope', 'width'],
  th: ['align', 'colspan', 'headers', 'height', 'rowspan', 'scope', 'width'],
  time: ['datetime'],
  tr: ['align'],
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', apos: "'", bull: '•', copy: '©', deg: '°', divide: '÷', gt: '>',
  hellip: '…', laquo: '«', lt: '<', mdash: '—', middot: '·', nbsp: '\u00a0',
  ndash: '–', plusmn: '±', quot: '"', raquo: '»', reg: '®', times: '×',
  trade: '™',
}

export interface HtmlAttr {
  readonly name: string
  readonly value: string | null
}

export interface HtmlTextNode {
  readonly type: 'text'
  readonly value: string
  readonly literal: boolean
}

export interface HtmlElementNode {
  readonly type: 'element'
  readonly tag: string
  readonly attrs: readonly HtmlAttr[]
  readonly children: readonly HtmlNode[]
}

export type HtmlNode = HtmlElementNode | HtmlTextNode

export type HtmlTagToken =
  | { readonly kind: 'comment' | 'declaration'; readonly end: number }
  | {
    readonly kind: 'open' | 'close' | 'self-closing'
    readonly tag: string
    readonly attrs: readonly HtmlAttr[]
    readonly end: number
  }

function isAsciiWhitespace(character: string | undefined): boolean {
  return character === ' ' || character === '\t' || character === '\n'
    || character === '\r' || character === '\f'
}

function isAsciiAlpha(character: string | undefined): boolean {
  return character !== undefined && /[A-Za-z]/u.test(character)
}

function isTagNameCharacter(character: string | undefined): boolean {
  return character !== undefined && /[A-Za-z0-9:-]/u.test(character)
}

/**
 * Decode the small set of HTML character references used in authored HTML.
 * Markdown text outside literal elements is still decoded by the host parser;
 * this helper covers attributes and `<pre>`/`<code>` text.
 */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/giu, (match, entity: string) => {
    if (entity[0] === '#') {
      const hex = entity[1] === 'x' || entity[1] === 'X'
      const codePoint = Number.parseInt(hex ? entity.slice(2) : entity.slice(1), hex ? 16 : 10)
      if (!Number.isFinite(codePoint) || codePoint <= 0 || codePoint > 0x10ffff
        || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return match
      try {
        return String.fromCodePoint(codePoint)
      } catch {
        return match
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

/** Parse one HTML tag, comment or declaration starting at `start` (`<`). */
export function parseHtmlTagAt(source: string, start: number): HtmlTagToken | null {
  if (source[start] !== '<') return null
  if (source.startsWith('<!--', start)) {
    const end = source.indexOf('-->', start + 4)
    return end === -1 ? null : { kind: 'comment', end: end + 3 }
  }
  if (source.startsWith('<![CDATA[', start)) {
    const end = source.indexOf(']]>', start + 9)
    return end === -1 ? null : { kind: 'declaration', end: end + 3 }
  }
  if (source.startsWith('<!', start) || source.startsWith('<?', start)) {
    const end = source.indexOf('>', start + 2)
    return end === -1 ? null : { kind: 'declaration', end: end + 1 }
  }

  let cursor = start + 1
  let closing = false
  if (source[cursor] === '/') {
    closing = true
    cursor += 1
  }
  if (!isAsciiAlpha(source[cursor])) return null
  const nameStart = cursor
  while (isTagNameCharacter(source[cursor])) cursor += 1
  const tag = source.slice(nameStart, cursor).toLowerCase()

  // HTML requires whitespace, `>`, or `/>` immediately after an opening tag
  // name. Without this check, autolinks such as <a@example.com> would look
  // like an `<a>` element with an attribute.
  if (!isAsciiWhitespace(source[cursor]) && source[cursor] !== '>'
    && !(source[cursor] === '/' && source[cursor + 1] === '>')) return null

  if (closing) {
    while (isAsciiWhitespace(source[cursor])) cursor += 1
    if (source[cursor] !== '>') return null
    return { kind: 'close', tag, attrs: [], end: cursor + 1 }
  }

  const attrs: HtmlAttr[] = []
  let closed = false
  let selfClosing = false
  while (cursor < source.length) {
    while (isAsciiWhitespace(source[cursor])) cursor += 1
    const character = source[cursor]
    if (character === '>') {
      cursor += 1
      closed = true
      break
    }
    if (character === '/' && source[cursor + 1] === '>') {
      cursor += 2
      closed = true
      selfClosing = true
      break
    }
    if (character === undefined) break
    const attrStart = cursor
    while (cursor < source.length && !/[\s"'<>/=]/u.test(source[cursor] ?? '')) cursor += 1
    if (cursor === attrStart) return null
    const attrName = source.slice(attrStart, cursor).toLowerCase()
    while (isAsciiWhitespace(source[cursor])) cursor += 1
    let value: string | null = null
    if (source[cursor] === '=') {
      cursor += 1
      while (isAsciiWhitespace(source[cursor])) cursor += 1
      const quote = source[cursor]
      if (quote === '"' || quote === "'") {
        cursor += 1
        const valueStart = cursor
        while (cursor < source.length && source[cursor] !== quote) cursor += 1
        if (cursor >= source.length) return null
        value = decodeHtmlEntities(source.slice(valueStart, cursor))
        cursor += 1
      } else {
        const valueStart = cursor
        while (cursor < source.length && !/[\s"'=<>`]/u.test(source[cursor] ?? '')) cursor += 1
        if (cursor === valueStart) return null
        value = decodeHtmlEntities(source.slice(valueStart, cursor))
      }
    }
    attrs.push({ name: attrName, value })
  }
  if (!closed) return null
  return { kind: selfClosing ? 'self-closing' : 'open', tag, attrs, end: cursor }
}

function sanitizeTextAttr(value: string, maxLength = 2048): string | undefined {
  const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '').trim()
  if (clean === '' || clean.length > maxLength) return undefined
  return clean
}

function sanitizeClass(value: string): string | undefined {
  const clean = value.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()
  if (clean === '' || clean.length > 1024) return undefined
  return clean
}

function sanitizeId(value: string): string | undefined {
  const clean = value.replace(/[\u0000-\u0020\u007f]/gu, '').trim()
  if (clean === '' || clean.length > 512 || /["'<>`=]/u.test(clean)) return undefined
  return clean
}

function schemeOf(value: string): string | null {
  const match = /^([a-z][a-z\d+.-]*):/iu.exec(value)
  return match === null ? null : match[1].toLowerCase()
}

function normalizedUrl(value: string): string {
  return value.replace(/[\u0000-\u0020\u007f]+/gu, '').trim()
}

function safeUrl(value: string, kind: 'href' | 'src' | 'cite'): string | undefined {
  const raw = value.trim().replace(/^[\u0000-\u0020\u007f]+/u, '')
  if (raw === '') return undefined
  const normalized = normalizedUrl(raw)
  if (normalized === '') return undefined
  if (/&(?:#x?[0-9a-f]+|[a-z][a-z0-9]+);/iu.test(normalized)) return undefined
  if (normalized.startsWith('//')) return raw
  if (normalized.startsWith('#')) return raw
  const scheme = schemeOf(normalized)
  if (scheme === null) return raw
  if (kind === 'src') {
    return scheme === 'http' || scheme === 'https' ? raw : undefined
  }
  if (scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel') return raw
  if (scheme === 'dsh-markdown-anchor') return raw
  return undefined
}

function isExternalHttpUrl(value: string | undefined): boolean {
  if (value === undefined) return false
  const normalized = normalizedUrl(value)
  return /^https?:/iu.test(normalized) || normalized.startsWith('//')
}

function sanitizeDimension(value: string): string | undefined {
  const clean = value.trim()
  return /^(?:\d+(?:\.\d+)?(?:%|px|em|rem|vh|vw)?|auto)$/iu.test(clean) ? clean : undefined
}

function sanitizeInteger(value: string, minimum: number, maximum: number): string | undefined {
  if (!/^-?\d+$/u.test(value.trim())) return undefined
  const number = Number.parseInt(value.trim(), 10)
  return number >= minimum && number <= maximum ? String(number) : undefined
}

function sanitizeTokenList(value: string): string | undefined {
  const tokens = value.trim().split(/\s+/u).filter(token => /^[A-Za-z][A-Za-z0-9_-]*$/u.test(token))
  return tokens.length === 0 ? undefined : Array.from(new Set(tokens)).join(' ')
}

function sanitizeAttrValue(tag: string, name: string, value: string, attrs: Map<string, HtmlAttr>): string | undefined {
  switch (name) {
    case 'class': return sanitizeClass(value)
    case 'dir': return /^(?:ltr|rtl|auto)$/iu.test(value.trim()) ? value.trim().toLowerCase() : undefined
    case 'id': return sanitizeId(value)
    case 'lang': return /^[A-Za-z0-9-]+$/u.test(value.trim()) ? value.trim() : undefined
    case 'title': return sanitizeTextAttr(value)
    case 'align': return /^(?:left|right|center|justify)$/iu.test(value.trim()) ? value.trim().toLowerCase() : undefined
    case 'width':
    case 'height': return sanitizeDimension(value)
    case 'colspan':
    case 'rowspan': return sanitizeInteger(value, 1, 1000)
    case 'span': return sanitizeInteger(value, 1, 1000)
    case 'start': return sanitizeInteger(value, -1_000_000, 1_000_000)
    case 'value': return sanitizeInteger(value, -1_000_000, 1_000_000)
    case 'type': return /^[1aAiI]$/u.test(value.trim()) ? value.trim() : undefined
    case 'scope': return /^(?:row|col|rowgroup|colgroup)$/iu.test(value.trim()) ? value.trim().toLowerCase() : undefined
    case 'headers': return sanitizeTokenList(value)
    case 'loading': return /^(?:lazy|eager)$/iu.test(value.trim()) ? value.trim().toLowerCase() : undefined
    case 'target': {
      const target = value.trim().toLowerCase()
      return target === '_blank' || target === '_self' ? target : undefined
    }
    case 'rel': {
      const tokens = sanitizeTokenList(value)
      if (tokens === undefined) return undefined
      const filtered = tokens.split(' ').filter(token => token.toLowerCase() !== 'opener')
      return filtered.length === 0 ? undefined : filtered.join(' ')
    }
    case 'href':
    case 'cite': return safeUrl(value, name === 'href' ? 'href' : 'cite')
    case 'src': return tag === 'img' ? safeUrl(value, 'src') : undefined
    case 'datetime': return sanitizeTextAttr(value, 128)
    case 'name': return sanitizeTextAttr(value, 128)
    default: return undefined
  }
}

/** Filter attributes by tag/name allowlists and validate dangerous values. */
export function sanitizeHtmlAttrs(tag: string, attrs: readonly HtmlAttr[]): HtmlAttr[] {
  const lowerTag = tag.toLowerCase()
  const allowed = new Set([...GLOBAL_ATTRS, ...(TAG_ATTRS[lowerTag] ?? [])])
  const seen = new Set<string>()
  const result: HtmlAttr[] = []
  const map = new Map<string, HtmlAttr>()

  for (const attr of attrs) {
    const name = attr.name.toLowerCase()
    if (!allowed.has(name) || seen.has(name)) continue
    seen.add(name)
    if (name === 'open' || name === 'reversed') {
      const clean: HtmlAttr = { name, value: null }
      result.push(clean)
      map.set(name, clean)
      continue
    }
    if (attr.value === null) continue
    const value = sanitizeAttrValue(lowerTag, name, attr.value, map)
    if (value === undefined) continue
    const clean: HtmlAttr = { name, value }
    result.push(clean)
    map.set(name, clean)
  }

  if (lowerTag === 'a') {
    const href = map.get('href')?.value
    const external = isExternalHttpUrl(href)
    const target = map.get('target')?.value
    const rel = map.get('rel')?.value
    if (!external) {
      // Internal/relative anchors should stay in the preview. Drop author
      // target/rel once there is no external HTTP(S) destination.
      for (const name of ['target', 'rel']) {
        const index = result.findIndex(attr => attr.name === name)
        if (index !== -1) result.splice(index, 1)
      }
    } else {
      if (target === undefined) {
        result.push({ name: 'target', value: '_blank' })
        const relIndex = result.findIndex(attr => attr.name === 'rel')
        if (relIndex !== -1) result.splice(relIndex, 1)
        result.push({ name: 'rel', value: 'noopener noreferrer' })
      } else if (target === '_blank') {
        const tokens = new Set((rel ?? '').split(/\s+/u).filter(Boolean))
        tokens.add('noopener')
        tokens.add('noreferrer')
        const relIndex = result.findIndex(attr => attr.name === 'rel')
        if (relIndex !== -1) result.splice(relIndex, 1)
        result.push({ name: 'rel', value: Array.from(tokens).join(' ') })
      }
    }
  }

  return result
}

function appendText(children: HtmlNode[], value: string, literal: boolean): void {
  if (value === '') return
  const last = children[children.length - 1]
  if (last !== undefined && last.type === 'text' && last.literal === literal) {
    children[children.length - 1] = { type: 'text', value: last.value + value, literal }
  } else {
    children.push({ type: 'text', value, literal })
  }
}

function lineEndAt(source: string, cursor: number): number {
  const found = source.indexOf('\n', cursor)
  return found === -1 ? source.length : found
}

/** Match a closing tag with the same name, skipping Markdown code regions. */
function findClosingTagEnd(source: string, tag: string, start: number): number | null {
  let cursor = start
  let depth = 1
  let lineStart = cursor === 0 || source[cursor - 1] === '\n'
  let fence: { readonly character: string; readonly length: number } | null = null

  while (cursor < source.length) {
    if (lineStart) {
      const end = lineEndAt(source, cursor)
      const line = source.slice(cursor, end)
      if (fence !== null) {
        const close = new RegExp(`^ {0,3}${fence.character === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`, 'u')
        if (close.test(line)) fence = null
        cursor = end + (end < source.length ? 1 : 0)
        lineStart = true
        continue
      }
      const opener = /^ {0,3}(`{3,}|~{3,})(?:[^`~]|$)/u.exec(line)
      if (opener !== null) {
        const character = opener[1][0]
        fence = { character, length: opener[1].length }
        cursor = end + (end < source.length ? 1 : 0)
        lineStart = true
        continue
      }
      lineStart = false
    }

    const character = source[cursor]
    if (character === '\\') {
      cursor += Math.min(2, source.length - cursor)
      continue
    }
    if (character === '`') {
      let run = 1
      while (source[cursor + run] === '`') run += 1
      const close = findBacktickRun(source, cursor + run, run)
      cursor = close === -1 ? cursor + run : close + run
      continue
    }
    if (character === '<') {
      const token = parseHtmlTagAt(source, cursor)
      if (token !== null && token.kind !== 'comment' && token.kind !== 'declaration') {
        if (token.tag === tag) {
          if (token.kind === 'close') {
            depth -= 1
            if (depth === 0) return token.end
          } else if (token.kind === 'open' && !VOID_HTML_TAGS.has(token.tag)) {
            depth += 1
          }
        }
        if (token.kind === 'open' && DROP_CONTENT_HTML_TAGS.has(token.tag)
          && !VOID_HTML_TAGS.has(token.tag) && token.tag !== 'embed') {
          cursor = dropTaggedContent(source, token.end, token.tag)
          continue
        }
        cursor = token.end
        continue
      }
      if (token !== null) {
        cursor = token.end
        continue
      }
    }
    if (character === '\n') {
      cursor += 1
      lineStart = true
      continue
    }
    cursor += 1
  }
  return null
}

function findBacktickRun(source: string, start: number, length: number): number {
  let cursor = start
  while (cursor < source.length) {
    const found = source.indexOf('`', cursor)
    if (found === -1) return -1
    let run = 1
    while (source[found + run] === '`') run += 1
    if (run === length) return found
    cursor = found + run
  }
  return -1
}

const RAW_TEXT_HTML_TAGS = new Set([
  'iframe', 'noembed', 'noframes', 'script', 'style', 'textarea', 'title', 'xmp',
])

function dropTaggedContent(source: string, start: number, tag: string): number {
  if (RAW_TEXT_HTML_TAGS.has(tag)) {
    const pattern = new RegExp(`</${tag}(?=[\\s/>])[^>]*>`, 'giu')
    pattern.lastIndex = start
    const match = pattern.exec(source)
    return match === null ? source.length : match.index + match[0].length
  }
  let depth = 1
  let cursor = start
  while (cursor < source.length) {
    const next = source.indexOf('<', cursor)
    if (next === -1) break
    const token = parseHtmlTagAt(source, next)
    if (token === null) {
      cursor = next + 1
      continue
    }
    if (token.kind === 'open' && token.tag === tag && !VOID_HTML_TAGS.has(token.tag)) {
      depth += 1
    } else if (token.kind === 'close' && token.tag === tag) {
      depth -= 1
      if (depth === 0) return token.end
    }
    cursor = token.end
  }
  return source.length
}

const P_CLOSERS = new Set([
  'address', 'article', 'aside', 'blockquote', 'caption', 'center', 'colgroup', 'dd',
  'details', 'div', 'dl', 'dt', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre',
  'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
])

/** Parse a mixed HTML + Markdown block into a safe element tree. */
export function parseHtmlNodes(input: string): HtmlNode[] {
  const source = input.replace(/\r\n?/gu, '\n')
  const root: HtmlNode[] = []
  const stack: Array<{
    readonly tag: string
    readonly attrs: readonly HtmlAttr[]
    readonly children: HtmlNode[]
    readonly literal: boolean
  }> = []
  let literalDepth = 0
  let cursor = 0
  let lineStart = true
  let fence: { readonly character: string; readonly length: number } | null = null

  const children = (): HtmlNode[] => (stack.length > 0 ? stack[stack.length - 1].children : root)
  const literal = (): boolean => literalDepth > 0

  const appendElement = (tag: string, attrs: readonly HtmlAttr[], elementChildren: readonly HtmlNode[]): void => {
    children().push({ type: 'element', tag, attrs, children: elementChildren })
  }

  const popFrame = (): void => {
    const frame = stack.pop()
    if (frame === undefined) return
    if (frame.literal) literalDepth -= 1
    children().push({ type: 'element', tag: frame.tag, attrs: frame.attrs, children: frame.children })
  }

  const closeFrame = (name?: string): void => {
    if (stack.length === 0) return
    if (name === undefined) {
      popFrame()
      return
    }
    let index = -1
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].tag === name) {
        index = i
        break
      }
    }
    if (index === -1) return
    while (stack.length > index) popFrame()
  }

  const openTag = (tag: string, attrs: readonly HtmlAttr[], selfClosing: boolean): void => {
    // HTML optional-end-tag rules used by authored HTML blocks. A block-level
    // start tag implicitly closes an open paragraph, matching browser parsing.
    if (P_CLOSERS.has(tag)) closeFrame('p')
    if (tag === 'li') closeFrame('li')
    if (tag === 'dt' || tag === 'dd') {
      closeFrame('dt')
      closeFrame('dd')
    }
    if (tag === 'tr') closeFrame('tr')
    if (tag === 'td' || tag === 'th') {
      closeFrame('td')
      closeFrame('th')
    }
    if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
      closeFrame('thead')
      closeFrame('tbody')
      closeFrame('tfoot')
    }
    if (tag === 'body' || tag === 'html') return

    const clean = sanitizeHtmlAttrs(tag, attrs)
    if (VOID_HTML_TAGS.has(tag) || selfClosing) {
      appendElement(tag, clean, [])
      return
    }
    const isLiteral = LITERAL_HTML_TAGS.has(tag)
    if (isLiteral) literalDepth += 1
    stack.push({ tag, attrs: clean, children: [], literal: isLiteral })
  }

  while (cursor < source.length) {
    if (lineStart) {
      const end = lineEndAt(source, cursor)
      const line = source.slice(cursor, end)
      if (fence !== null) {
        appendText(children(), line, literal())
        if (end < source.length) appendText(children(), '\n', literal())
        const close = new RegExp(`^ {0,3}${fence.character === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`, 'u')
        if (close.test(line)) fence = null
        cursor = end + (end < source.length ? 1 : 0)
        lineStart = true
        continue
      }
      const opener = /^ {0,3}(`{3,}|~{3,})(?:[^`~]|$)/u.exec(line)
      if (opener !== null) {
        fence = { character: opener[1][0], length: opener[1].length }
        appendText(children(), line, literal())
        if (end < source.length) appendText(children(), '\n', literal())
        cursor = end + (end < source.length ? 1 : 0)
        lineStart = true
        continue
      }
      lineStart = false
    }

    const character = source[cursor]
    if (character === '\n') {
      appendText(children(), '\n', literal())
      cursor += 1
      lineStart = true
      continue
    }
    if (character === '\\' && cursor + 1 < source.length) {
      appendText(children(), source.slice(cursor, cursor + 2), literal())
      cursor += 2
      lineStart = false
      continue
    }
    if (character === '`') {
      let run = 1
      while (source[cursor + run] === '`') run += 1
      const close = findBacktickRun(source, cursor + run, run)
      const end = close === -1 ? cursor + run : close + run
      appendText(children(), source.slice(cursor, end), literal())
      cursor = end
      lineStart = false
      continue
    }
    if (character === '<') {
      const token = parseHtmlTagAt(source, cursor)
      if (token !== null) {
        const raw = source.slice(cursor, token.end)
        cursor = token.end
        if (token.kind === 'comment' || token.kind === 'declaration') {
          lineStart = raw.endsWith('\n')
          continue
        }
        if (token.kind === 'close') {
          if (ALLOWED_HTML_TAGS.has(token.tag)) {
            closeFrame(token.tag)
          } else if (!DROP_CONTENT_HTML_TAGS.has(token.tag) && !STRIP_HTML_TAGS.has(token.tag)) {
            appendText(children(), raw, literal())
          }
          lineStart = false
          continue
        }
        const tag = token.tag
        if (!ALLOWED_HTML_TAGS.has(tag)) {
          if (DROP_CONTENT_HTML_TAGS.has(tag)) {
            if (token.kind === 'open' && !VOID_HTML_TAGS.has(tag) && tag !== 'embed') {
              cursor = dropTaggedContent(source, cursor, tag)
            }
          } else if (!STRIP_HTML_TAGS.has(tag)) {
            appendText(children(), raw, literal())
          }
          lineStart = false
          continue
        }
        openTag(tag, token.attrs, token.kind === 'self-closing')
        lineStart = false
        continue
      }
    }
    appendText(children(), character, literal())
    cursor += 1
    lineStart = false
  }

  while (stack.length > 0) popFrame()
  return root
}

/** Scan outside code for any allowed HTML tag. */
export function containsAllowedHtml(source: string): boolean {
  let cursor = 0
  while (cursor < source.length) {
    const character = source[cursor]
    if (character === '\\') {
      cursor += Math.min(2, source.length - cursor)
      continue
    }
    if (character === '`') {
      let run = 1
      while (source[cursor + run] === '`') run += 1
      const close = findBacktickRun(source, cursor + run, run)
      cursor = close === -1 ? cursor + run : close + run
      continue
    }
    if (character === '<') {
      const token = parseHtmlTagAt(source, cursor)
      if (token !== null && token.kind !== 'comment' && token.kind !== 'declaration'
        && ALLOWED_HTML_TAGS.has(token.tag)) return true
      if (token !== null) cursor = token.end
      else cursor += 1
      continue
    }
    cursor += 1
  }
  return false
}

function htmlFence(content: string): string[] {
  let longest = 0
  for (const match of content.matchAll(/`+/gu)) longest = Math.max(longest, match[0].length)
  const delimiter = '`'.repeat(Math.max(3, longest + 1))
  return [`${delimiter}${HTML_FENCE_LANG} ${HTML_FENCE_META}`, content, delimiter]
}

function isHeadingOrListStart(line: string): boolean {
  return /^ {0,3}(?:#{1,6}(?:\s|$)|>|(?:[-+*]|\d+[.)])\s+|\|)/u.test(line)
}

function isFenceStart(line: string): boolean {
  return /^ {0,3}(`{3,}|~{3,})/u.test(line)
}

function isThematicBreak(line: string): boolean {
  return /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u.test(line)
}

function isListMarker(line: string): boolean {
  return /^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/u.test(line)
}

function isBlockquoteLine(line: string): boolean {
  return /^ {0,3}>/u.test(line)
}

function isFootnoteDefinition(line: string): boolean {
  return /^ {0,3}\[\^[^\]]+\]:/u.test(line)
}

function isTableDelimiterRow(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false
  const cells = trimmed.replace(/^\|/u, '').replace(/\|$/u, '').split('|').map(cell => cell.trim())
  return cells.length > 0 && cells.every(cell => /^:?-+:?$/u.test(cell))
}

function isTableStart(lines: readonly string[], index: number): boolean {
  return lines[index].includes('|') && index + 1 < lines.length && isTableDelimiterRow(lines[index + 1])
}

/**
 * Turn raw HTML blocks (and Markdown paragraphs/headings containing inline
 * HTML) into private fenced blocks for the DSH engine.
 *
 * Lines that belong to a list, blockquote, GFM table, footnote definition or
 * HTML raw-text region stay literal. Wrapping only part of such a block would
 * change its Markdown structure.
 */
export function transformDshHtml(raw: string): string {
  if (!raw.includes('<')) return raw
  const text = raw.replace(/\r\n?/gu, '\n')
  const lines = text.split('\n')
  const out: string[] = []
  const offsets: number[] = []
  let offset = 0
  for (const line of lines) {
    offsets.push(offset)
    offset += line.length + 1
  }

  let fence: { readonly character: string; readonly length: number } | null = null
  let rawSkip: 'comment' | { readonly tag: string } | null = null
  let context: 'list' | 'quote' | 'table' | 'footnote' | null = null
  let lastList = false
  let index = 0
  while (index < lines.length) {
    const line = lines[index]

    if (rawSkip !== null) {
      out.push(line)
      index += 1
      if (rawSkip === 'comment') {
        if (line.includes('-->')) rawSkip = null
      } else {
        const close = new RegExp(`</${rawSkip.tag}(?=[\\s/>])[^>]*>`, 'iu')
        if (close.test(line)) rawSkip = null
      }
      continue
    }

    if (fence === null) {
      const opener = /^ {0,3}(`{3,}|~{3,})/u.exec(line)
      if (opener !== null) {
        fence = { character: opener[1][0], length: opener[1].length }
        out.push(line)
        index += 1
        continue
      }
    } else {
      const close = new RegExp(`^ {0,3}${fence.character === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`, 'u')
      if (close.test(line)) fence = null
      out.push(line)
      index += 1
      continue
    }

    if (line.trim() === '') {
      if (context === 'list') lastList = true
      else if (context !== null) lastList = false
      context = null
      out.push(line)
      index += 1
      continue
    }

    // Protect multi-line HTML comments and raw-text elements from being
    // rewritten as Markdown blocks (for example a details block inside a
    // comment or a script string).
    const leading = /^ {0,3}/u.exec(line)?.[0].length ?? 0
    if (line.startsWith('<!--', leading) && !line.includes('-->', leading + 4)) {
      rawSkip = 'comment'
      lastList = false
      out.push(line)
      index += 1
      continue
    }
    if (line[leading] === '<') {
      const rawToken = parseHtmlTagAt(line, leading)
      if (rawToken !== null && rawToken.kind === 'open'
        && DROP_CONTENT_HTML_TAGS.has(rawToken.tag) && !VOID_HTML_TAGS.has(rawToken.tag)) {
        const close = new RegExp(`</${rawToken.tag}(?=[\\s/>])[^>]*>`, 'iu')
        if (!close.test(line.slice(rawToken.end))) {
          rawSkip = { tag: rawToken.tag }
          lastList = false
          out.push(line)
          index += 1
          continue
        }
      }
    }

    if (context !== null) {
      out.push(line)
      index += 1
      continue
    }
    if (lastList && /^ {2,}/u.test(line)) {
      context = 'list'
      out.push(line)
      index += 1
      continue
    }
    if (lastList) lastList = false

    if (isThematicBreak(line)) {
      out.push(line)
      index += 1
      continue
    }
    if (isListMarker(line)) {
      context = 'list'
      lastList = true
      out.push(line)
      index += 1
      continue
    }
    if (isBlockquoteLine(line)) {
      context = 'quote'
      out.push(line)
      index += 1
      continue
    }
    if (isFootnoteDefinition(line)) {
      context = 'footnote'
      out.push(line)
      index += 1
      continue
    }
    if (isTableStart(lines, index)) {
      context = 'table'
      out.push(line)
      index += 1
      continue
    }

    let handledBlock = false
    if (line[leading] === '<') {
      const token = parseHtmlTagAt(line, leading)
      if (token !== null && token.kind !== 'comment' && token.kind !== 'declaration'
        && ALLOWED_HTML_TAGS.has(token.tag) && BLOCK_HTML_TAGS.has(token.tag)) {
        if (VOID_HTML_TAGS.has(token.tag) || token.kind === 'self-closing') {
          const content = line.slice(leading)
          out.push(...htmlFence(content))
          index += 1
          handledBlock = true
        } else {
          const startAbsolute = offsets[index] + leading
          const closeEnd = findClosingTagEnd(text, token.tag, offsets[index] + token.end)
          if (closeEnd !== null) {
            const endLine = findLineForOffset(offsets, closeEnd - 1, lines)
            const content = text.slice(startAbsolute, closeEnd)
            out.push(...htmlFence(content))
            const lineEnd = offsets[endLine] + lines[endLine].length
            const suffix = text.slice(closeEnd, lineEnd)
            if (suffix.trim() !== '') {
              out.push(...transformDshHtml(suffix.replace(/^\s+/u, '')).split('\n'))
            }
            index = endLine + 1
            handledBlock = true
          } else {
            // An unclosed block tag is likely streaming/incomplete HTML. Leave
            // the rest of the document literal instead of wrapping inner tags
            // as if they were independent blocks; a later complete render
            // transforms them once the closing tag arrives.
            out.push(...lines.slice(index))
            index = lines.length
            handledBlock = true
          }
        }
      }
    }
    if (handledBlock) continue

    const heading = /^( {0,3})(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/u.exec(line)
    if (heading !== null) {
      let content = (heading[3] ?? '').replace(/[ \t]+#+[ \t]*$/u, '')
      if (content !== '' && containsAllowedHtml(content)) {
        const level = heading[2].length
        out.push(...htmlFence(`<h${level}>${content}</h${level}>`))
        index += 1
        continue
      }
      out.push(line)
      index += 1
      continue
    }

    if (/^ {4,}\S/u.test(line) || isHeadingOrListStart(line) || isFenceStart(line)) {
      out.push(line)
      index += 1
      continue
    }

    // Gather a Markdown paragraph and wrap it only when it contains real HTML.
    let end = index
    while (end < lines.length) {
      const current = lines[end]
      if (current.trim() === '') break
      if (end > index) {
        if (isFenceStart(current) || isHeadingOrListStart(current)
          || isFootnoteDefinition(current) || isTableStart(lines, end)) break
        const lead = /^ {0,3}/u.exec(current)?.[0].length ?? 0
        if (current[lead] === '<') {
          const possible = parseHtmlTagAt(current, lead)
          if (possible !== null && possible.kind !== 'comment' && possible.kind !== 'declaration'
            && ALLOWED_HTML_TAGS.has(possible.tag) && BLOCK_HTML_TAGS.has(possible.tag)) break
        }
      }
      end += 1
    }
    const paragraph = lines.slice(index, end).join('\n')
    if (containsAllowedHtml(paragraph)) {
      out.push(...htmlFence(paragraph))
    } else {
      out.push(...lines.slice(index, end))
    }
    index = end
  }

  return out.join('\n')
}

function findLineForOffset(offsets: readonly number[], target: number, lines: readonly string[]): number {
  let low = 0
  let high = offsets.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const start = offsets[middle]
    const end = start + lines[middle].length
    if (target < start) high = middle - 1
    else if (target > end) low = middle + 1
    else return middle
  }
  return Math.max(0, Math.min(lines.length - 1, low))
}
