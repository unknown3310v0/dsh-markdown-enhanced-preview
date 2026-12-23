/**
 * React renderer for raw HTML regions in the DSH engine.
 *
 * It never uses `dangerouslySetInnerHTML`: every tag is constructed from the
 * allowlist in `dshHtml.ts`, and any Markdown found between tags is handed
 * back to the host's own `MarkdownText` (so fences still receive the DSH
 * delegate for Mermaid / PlantUML). That keeps React ownership of the DOM and
 * lets `<details>` elements natively expand and collapse.
 */
import * as React from 'react'
import { markdownImageUrl } from './markdownImageUrl'
import {
  BLOCK_HTML_TAGS,
  LITERAL_HTML_TAGS,
  VOID_HTML_TAGS,
  decodeHtmlEntities,
  parseHtmlNodes,
  type HtmlElementNode,
  type HtmlNode,
} from './dshHtml'

type MarkdownTextComponent = React.ComponentType<Record<string, unknown>>

export interface HtmlBlockProps {
  readonly source: string
  readonly streaming: boolean
  readonly MarkdownText: MarkdownTextComponent
  readonly labels: unknown
  readonly pathImages: unknown
  readonly baseUri: string
  readonly documentPath?: string
}

type RenderContext = {
  readonly MarkdownText: MarkdownTextComponent
  readonly labels: unknown
  readonly pathImages: unknown
  readonly streaming: boolean
  readonly baseUri: string
  readonly documentPath?: string
}

const INLINE_CONTENT_TAGS = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'caption', 'cite', 'code', 'data', 'dd', 'del',
  'dfn', 'dt', 'em', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'i', 'ins',
  'kbd', 'mark', 'p', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'summary',
  'sup', 'td', 'th', 'time', 'u', 'var',
])

function isStructuralMarkdown(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '') return false
  const blocks = trimmed.split(/\n[ \t]*\n+/u)
  if (blocks.length > 1) return true
  for (const line of trimmed.split('\n')) {
    if (/^\s{0,3}(?:#{1,6}(?:\s|$)|>|(?:[-+*]|\d+[.)])\s+|\||(?:-{3,}|\*{3,}|_{3,})\s*$|`{3,}|~{3,})/u.test(line)) return true
  }
  return false
}

function isBlockish(node: HtmlNode): boolean {
  if (node.type === 'element') return BLOCK_HTML_TAGS.has(node.tag)
  return !node.literal && isStructuralMarkdown(node.value)
}

function hasVisibleContent(nodes: readonly HtmlNode[]): boolean {
  return nodes.some((node) => {
    if (node.type === 'element') return true
    return node.value.trim() !== ''
  })
}

function textOpts(ctx: RenderContext): Record<string, unknown> {
  return {
    streaming: ctx.streaming,
    labels: ctx.labels,
    pathImages: ctx.pathImages,
  }
}

function hasInlineMarkdown(value: string): boolean {
  return /[\\`*_[~<$]|\n/u.test(value)
    || /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);/iu.test(value)
}

function renderInlineMarkdown(value: string, ctx: RenderContext): React.ReactNode {
  if (value === '') return null
  if (!hasInlineMarkdown(value)) return decodeHtmlEntities(value)
  if (value.trim() === '') return value
  const match = /^(\s*)([\s\S]*?)(\s*)$/u.exec(value)
  if (match === null) return value
  const [, leading, core, trailing] = match
  if (core === '') return value
  return (
    <>
      {leading}
      <span className="mep-html-inline-md">
        <ctx.MarkdownText text={core} {...textOpts(ctx)} />
      </span>
      {trailing}
    </>
  )
}

function renderMarkdownBlock(text: string, ctx: RenderContext): React.ReactNode {
  return (
    <div className="mep-html-markdown-block">
      <ctx.MarkdownText text={text} {...textOpts(ctx)} />
    </div>
  )
}

function renderInlineNodes(nodes: readonly HtmlNode[], ctx: RenderContext): React.ReactNode[] {
  return nodes.map((node, index) => (
    <React.Fragment key={index}>
      {node.type === 'text'
        ? (node.literal ? decodeHtmlEntities(node.value) : renderInlineMarkdown(node.value, ctx))
        : renderElement(node, ctx)}
    </React.Fragment>
  ))
}

function renderBlockFlow(nodes: readonly HtmlNode[], ctx: RenderContext): React.ReactNode[] {
  const rendered: React.ReactNode[] = []
  let run: HtmlNode[] = []
  let key = 0

  const flush = (): void => {
    if (run.length === 0) return
    if (hasVisibleContent(run)) {
      rendered.push(
        <p className="mep-html-paragraph" key={`run-${key++}`}>
          {renderInlineNodes(run, ctx)}
        </p>,
      )
    }
    run = []
  }

  for (const node of nodes) {
    if (!isBlockish(node)) {
      run.push(node)
      continue
    }
    flush()
    if (node.type === 'text') {
      rendered.push(
        <React.Fragment key={`text-${key++}`}>
          {renderMarkdownBlock(node.value, ctx)}
        </React.Fragment>,
      )
    } else {
      rendered.push(<React.Fragment key={`element-${key++}`}>{renderElement(node, ctx)}</React.Fragment>)
    }
  }
  flush()
  return rendered
}

function renderRoot(nodes: readonly HtmlNode[], ctx: RenderContext): React.ReactNode {
  const meaningful = nodes.filter(node => !(node.type === 'text' && node.value.trim() === ''))
  if (meaningful.length === 0) return null
  if (!meaningful.some(isBlockish)) {
    return (
      <p className="mep-html-paragraph">
        {renderInlineNodes(nodes, ctx)}
      </p>
    )
  }
  return renderBlockFlow(nodes, ctx)
}

function elementProps(node: HtmlElementNode, ctx: RenderContext): Record<string, unknown> {
  const props: Record<string, unknown> = { 'data-mep-html': node.tag }
  for (const attr of node.attrs) {
    const value = attr.value
    if (value === null) {
      if (attr.name === 'open' || attr.name === 'reversed') props[attr.name] = true
      continue
    }
    if (attr.name === 'class') {
      props.className = value
      continue
    }
    if (attr.name === 'colspan') {
      props.colSpan = value
      continue
    }
    if (attr.name === 'rowspan') {
      props.rowSpan = value
      continue
    }
    if (attr.name === 'datetime') {
      props.dateTime = value
      continue
    }
    if (node.tag === 'img' && attr.name === 'src') continue
    props[attr.name] = value
  }

  if (node.tag === 'img') {
    const src = attrValue(node, 'src')
    const resolved = src === undefined ? undefined : resolveImageSrc(src, ctx)
    if (resolved !== undefined) props.src = resolved
  }
  return props
}

function attrValue(node: HtmlElementNode, name: string): string | undefined {
  return node.attrs.find(attr => attr.name === name)?.value ?? undefined
}

function resolveImageSrc(src: string, ctx: RenderContext): string | undefined {
  const trimmed = src.trim()
  if (trimmed === '') return undefined
  if (/^(?:https?:)?\/\//iu.test(trimmed) || trimmed.startsWith('/api/')) return trimmed
  return markdownImageUrl(ctx.baseUri, ctx.documentPath, trimmed)
}

function renderElementChildren(node: HtmlElementNode, ctx: RenderContext): React.ReactNode[] {
  if (LITERAL_HTML_TAGS.has(node.tag) || INLINE_CONTENT_TAGS.has(node.tag)) {
    return renderInlineNodes(node.children, ctx)
  }
  if (node.children.some(isBlockish)) return renderBlockFlow(node.children, ctx)
  return renderInlineNodes(node.children, ctx)
}

function renderElement(node: HtmlElementNode, ctx: RenderContext): React.ReactNode {
  if (node.tag === 'img') {
    const props = elementProps(node, ctx)
    if (typeof props.src !== 'string') return null
    if (props.alt === undefined) props.alt = ''
    return React.createElement('img', props)
  }

  if (node.tag === 'details') {
    const summaryIndex = node.children.findIndex(child => child.type === 'element' && child.tag === 'summary')
    const summary = summaryIndex === -1 ? undefined : node.children[summaryIndex]
    const rest = node.children.filter((_, index) => index !== summaryIndex)
    const children: React.ReactNode[] = []
    if (summary !== undefined) {
      children.push(
        <React.Fragment key="summary">
          {renderElement(summary, ctx)}
        </React.Fragment>,
      )
    }
    if (hasVisibleContent(rest)) {
      children.push(
        <div className="mep-html-details-body" key="body">
          {renderBlockFlow(rest, ctx)}
        </div>,
      )
    }
    return React.createElement('details', elementProps(node, ctx), ...children)
  }

  if (VOID_HTML_TAGS.has(node.tag)) {
    return React.createElement(node.tag, elementProps(node, ctx))
  }

  if (node.tag === 'table') {
    const table = React.createElement('table', elementProps(node, ctx), ...renderElementChildren(node, ctx))
    return <div className="mep-html-table-wrap" tabIndex={0}>{table}</div>
  }

  return React.createElement(node.tag, elementProps(node, ctx), ...renderElementChildren(node, ctx))
}

export function HtmlBlock({
  source,
  streaming,
  MarkdownText,
  labels,
  pathImages,
  baseUri,
  documentPath,
}: HtmlBlockProps): React.ReactElement {
  const nodes = React.useMemo(() => parseHtmlNodes(source), [source])
  const ctx: RenderContext = { MarkdownText, labels, pathImages, streaming, baseUri, documentPath }
  return (
    <div className="mep-html-block">
      {renderRoot(nodes, ctx)}
    </div>
  )
}
