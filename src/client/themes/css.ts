/**
 * Scoped CSS generator for One Markdown preview themes.
 *
 * Follows the exact scoping pattern verified in this DSH installation:
 * `.mep-document[data-mep-root][data-mep-theme="<id>"]` with `--om-*` custom
 * properties and targeted `!important` overrides so both DSH's `MarkdownText`
 * and `markstream-vue` are styled consistently without leaking outside the
 * document preview.
 */
import type { PreviewTheme } from './data'

export const THEME_STYLE_ID = 'dsh-markdown-enhanced-preview/theme'

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/u, '')
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.slice(0, 6)
  const n = Number.parseInt(full, 16)
  if (Number.isNaN(n)) return [128, 128, 128]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return `#${[r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('')}`
}

/** Mix `foreground` into `background` by `weight` (0..1). */
export function mixHex(background: string, foreground: string, weight: number): string {
  const [br, bg, bb] = hexToRgb(background)
  const [fr, fg, fb] = hexToRgb(foreground)
  const w = Math.max(0, Math.min(1, weight))
  return rgbToHex(br + (fr - br) * w, bg + (fg - bg) * w, bb + (fb - bb) * w)
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  const a = Math.max(0, Math.min(1, alpha))
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

export function buildThemeCss(theme: PreviewTheme): string {
  const { palette: p, mode, id } = theme
  const isDark = mode === 'dark'
  const root = `.mep-document[data-mep-root][data-mep-theme="${id}"]`
  const content = `${root} .mep-content`
  const scroller = `[data-textpreview-body]:has(${root})`

  const soft = p.lineBg !== '' ? p.lineBg : mixHex(p.bg, p.text, isDark ? 0.06 : 0.04)
  const surface2 = mixHex(p.bg, p.text, isDark ? 0.12 : 0.07)
  const line = p.border !== '' ? p.border : mixHex(p.bg, p.text, isDark ? 0.16 : 0.14)
  const border2 = mixHex(p.bg, p.text, isDark ? 0.24 : 0.22)
  const secondary = mixHex(p.bg, p.text, isDark ? 0.72 : 0.68)
  const tertiary = mixHex(p.bg, p.text, isDark ? 0.52 : 0.50)
  const selection = p.selectionBg !== '' ? p.selectionBg : withAlpha(p.link, isDark ? 0.35 : 0.22)
  const codeBanner = mixHex(soft, p.text, isDark ? 0.05 : 0.04)

  const lines: string[] = [
    `${scroller} {`,
    `  background-color: ${p.bg};`,
    `  color: ${p.text};`,
    `  color-scheme: ${isDark ? 'dark' : 'light'};`,
    `}`,
    `${root} {`,
    `  --om-h1: ${p.h1};`,
    `  --om-h2: ${p.h2};`,
    `  --om-h3: ${p.h3};`,
    `  --om-h4: ${p.h4};`,
    `  --om-h5: ${p.h5};`,
    `  --om-h6: ${p.h6};`,
    `  --om-link: ${p.link};`,
    `  --om-strong: ${p.strong};`,
    `  --om-emph: ${p.emph};`,
    `  --om-ul: ${p.ul};`,
    `  --om-quote: ${p.quote};`,
    `  --om-inlineCode: ${p.inlineCode};`,
    `  --om-blockCode: ${p.blockCode};`,
    `  --om-table: ${p.table};`,
    `  --om-hr: ${p.hr};`,
    `  --om-strike: ${p.strikethrough};`,
    `  --om-text: ${p.text};`,
    `  --om-bg: ${p.bg};`,
    `  --om-soft: ${soft};`,
    `  --om-line: ${line};`,
    `  color-scheme: ${isDark ? 'dark' : 'light'};`,
    `  color: var(--om-text);`,
    `  background: var(--om-bg);`,
    `  padding: clamp(12px, 3%, 28px);`,
    `  min-height: 100%;`,
    `  box-sizing: border-box;`,
    `  --dsw-alias-bg-base: var(--om-bg);`,
    `  --dsw-alias-bg-layer-1: var(--om-soft);`,
    `  --dsw-alias-bg-layer-2: ${surface2};`,
    `  --dsw-alias-bg-overlay: var(--om-soft);`,
    `  --dsw-alias-interactive-bg-hover: ${surface2};`,
    `  --dsw-alias-label-primary: var(--om-text);`,
    `  --dsw-alias-label-secondary: ${secondary};`,
    `  --dsw-alias-label-tertiary: ${tertiary};`,
    `  --dsw-alias-border-l1: var(--om-line);`,
    `  --dsw-alias-border-l2: ${border2};`,
    `  --dsw-alias-brand-primary: var(--om-link);`,
    `  --dsw-alias-link: var(--om-link);`,
    `  --dsw-alias-markdown-code-block: var(--om-soft);`,
    `  --dsw-alias-markdown-code-block-banner: ${codeBanner};`,
    `  --dsl-code-block-background: var(--om-soft);`,
    `  --dsl-code-block-banner-background-color: ${codeBanner};`,
    `}`,
    `${root} ::selection { background: ${selection}; }`,
    `${content} { max-width: 880px; margin: auto; overflow-wrap: anywhere; }`,
    `${content} :is(.mep-engine, .markstream-vue, p, li, td, th, blockquote) {`,
    `  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", "Microsoft YaHei", sans-serif !important;`,
    `  font-size: 16px !important;`,
    `  line-height: 1.65 !important;`,
    `  color: var(--om-text) !important;`,
    `}`,
    `${content} :is(h1, h2, h3, h4, h5, h6) {`,
    `  line-height: 1.3 !important;`,
    `  font-weight: 600 !important;`,
    `  margin: 1.35em 0 0.6em !important;`,
    `  font-family: inherit !important;`,
    `}`,
    `${content} :is(h1, h2) { padding-bottom: 0.3em; border-bottom: 1px solid var(--om-line) !important; }`,
    `${content} h1 { color: var(--om-h1) !important; font-size: 2em !important; }`,
    `${content} h2 { color: var(--om-h2) !important; font-size: 1.5em !important; }`,
    `${content} h3 { color: var(--om-h3) !important; font-size: 1.25em !important; }`,
    `${content} h4 { color: var(--om-h4) !important; font-size: 1em !important; }`,
    `${content} h5 { color: var(--om-h5) !important; font-size: 0.875em !important; }`,
    `${content} h6 { color: var(--om-h6) !important; font-size: 0.85em !important; }`,
    `${content} a:not([href*="dsh-citation"]) { color: var(--om-link) !important; }`,
    `${content} :is(strong, b) { color: var(--om-strong) !important; }`,
    `${content} :is(em, i) { color: var(--om-emph) !important; }`,
    `${content} :is(del, s) { color: var(--om-strike) !important; }`,
    `${content} li::marker { color: var(--om-ul); }`,
    `${content} blockquote {`,
    `  margin: 1em 0;`,
    `  padding: 0.1em 1em;`,
    `  border-left: 4px solid var(--om-quote) !important;`,
    `  background: var(--om-soft) !important;`,
    `}`,
    `${content} :not(pre) > code:not(pre *) {`,
    `  color: var(--om-inlineCode) !important;`,
    `  background: var(--om-soft) !important;`,
    `  padding: 0.16em 0.4em;`,
    `  border-radius: 4px;`,
    `  font-size: 0.9em;`,
    `}`,
    `${content} pre {`,
    `  background: var(--om-soft) !important;`,
    `  color: var(--om-blockCode);`,
    `  border-radius: 7px;`,
    `  overflow: auto;`,
    `}`,
    `${content} pre code { color: var(--om-blockCode); background: transparent; }`,
    `${content} table { color: var(--om-table); }`,
    `${content} :is(th, td) { border: 1px solid var(--om-line) !important; padding: 0.4em 0.8em; }`,
    `${content} :is(th, tr:nth-child(even) td) { background: var(--om-soft) !important; }`,
    `${content} hr { border: 0; border-top: 2px solid var(--om-hr); }`,
  ]

  if (p.codeComment !== '') {
    lines.push(`${content} .token.comment, ${content} .token.prolog, ${content} .token.doctype, ${content} .token.cdata { color: ${p.codeComment}; }`)
  }
  if (p.codeKeyword !== '') {
    lines.push(`${content} .token.keyword, ${content} .token.operator, ${content} .token.control { color: ${p.codeKeyword}; }`)
  }
  if (p.codeString !== '') {
    lines.push(`${content} .token.string, ${content} .token.regex, ${content} .token.inserted { color: ${p.codeString}; }`)
  }
  if (p.codeNumber !== '') {
    lines.push(`${content} .token.number, ${content} .token.boolean, ${content} .token.constant { color: ${p.codeNumber}; }`)
  }
  if (p.codeAttribute !== '') {
    lines.push(`${content} .token.attr-name, ${content} .token.property, ${content} .token.function, ${content} .token.class-name { color: ${p.codeAttribute}; }`)
  }
  if (p.codePreprocessor !== '') {
    lines.push(`${content} .token.atrule, ${content} .token.builtin, ${content} .token.tag { color: ${p.codePreprocessor}; }`)
  }
  if (p.codeChar !== '') {
    lines.push(`${content} .token.char, ${content} .token.symbol, ${content} .token.selector { color: ${p.codeChar}; }`)
  }

  lines.push(
    `${root} .mep-toc-panel {`,
    `  background: var(--om-soft);`,
    `  border-color: ${border2};`,
    `}`,
  )

  return lines.join('\n')
}
