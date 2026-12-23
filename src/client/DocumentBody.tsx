/**
 * Enhanced Markdown document body.
 *
 * The host document preview owns reading, paging, refresh, tab state and the
 * scroll container. This component only renders the accumulated text:
 *
 *   source -> frontmatter split -> citation-link preprocessing
 *          -> DSH engine (host MarkdownText + fence delegation)
 *          -> markstream-vue engine
 *
 * The DSH engine is the default. Every failure of its host-primitives lookup or
 * render falls back to markstream-vue, so a host upgrade cannot blank the pane.
 */
import * as React from 'react'
import { createPortal } from 'react-dom'
import { useHostTheme } from './theme'
import { extractCitationSources, splitFrontmatter } from './frontmatter'
import { FrontmatterBox } from './frontmatterView'
import { applyCitationLinks, rewriteDshAnchorLinks, rewriteLocalImages } from './textTransform'
import { DshEngine } from './DshEngine'
import { MarkstreamEngine } from './MarkstreamEngine'
import { EngineErrorBoundary } from './EngineErrorBoundary'
import { getPrimitives, getPrimitivesFailure } from './primitives'
import { useEngine } from './preferences'
import { useEffectiveThemeId } from './themePreferences'
import { buildThemeCss, getThemeById, THEME_STYLE_ID } from './themes'
import { dshAnchorHash, findHeadingIndexByHash, pickActiveHeadingIndex } from './toc'
import type { Translator } from './types'

type ResourceSnapshot = { value?: { absolutePath?: string } }

type DocumentBodyProps = {
  content: { kind: string; text?: string; eof?: boolean }
  resourceAddress: string
  // Standard session prop in DSH 0.2.x/0.3.x; kept optional so a host that
  // changes this standard seat still renders the body without local paths.
  useResource?: (address: string) => ResourceSnapshot
  t: Translator
}

type HeadingItem = { level: number; title: string; element: HTMLElement }

function isInsideClosedDetails(element: Element): boolean {
  let details = element.closest('details')
  while (details !== null) {
    if (!details.hasAttribute('open')) {
      const summary = Array.from(details.children)
        .find(child => child.tagName === 'SUMMARY')
      if (summary === undefined || !summary.contains(element)) return true
    }
    details = details.parentElement?.closest('details') ?? null
  }
  return false
}

function collectHeadings(root: HTMLElement): HeadingItem[] {
  return Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6'))
    .filter(element => !isInsideClosedDetails(element))
    .map((element) => {
      const node = element as HTMLElement
      return {
        level: Number(node.tagName.slice(1)),
        title: (node.textContent ?? '').replace(/\s+/gu, ' ').trim(),
        element: node,
      }
    })
}

function sameHeadings(left: HeadingItem[], right: HeadingItem[]): boolean {
  if (left.length !== right.length) return false
  return left.every((item, index) => (
    item.level === right[index].level
    && item.title === right[index].title
    && item.element === right[index].element
  ))
}

export function DocumentBody({ content, resourceAddress, useResource, t }: DocumentBodyProps): React.ReactElement | null {
  const meta = typeof useResource === 'function' ? useResource(resourceAddress) : undefined
  const absolutePath = meta?.value?.absolutePath
  const text = content.kind === 'text' ? (content.text ?? '') : ''
  const streaming = content.kind !== 'text' || content.eof !== true

  const dark = useHostTheme()
  const effectiveThemeId = useEffectiveThemeId(dark)
  const activeTheme = React.useMemo(() => getThemeById(effectiveThemeId), [effectiveThemeId])
  const effectiveDark = activeTheme !== undefined ? activeTheme.mode === 'dark' : dark
  const engine = useEngine()
  const primitives = getPrimitives()
  const dshAvailable = primitives !== null
  const effectiveEngine = engine === 'dsh' && dshAvailable ? 'dsh' : 'markstream'

  React.useEffect(() => {
    if (typeof document === 'undefined') return
    let styleTag = document.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null
    if (activeTheme === undefined) {
      if (styleTag !== null) styleTag.textContent = ''
      return
    }
    if (styleTag === null) {
      styleTag = document.createElement('style')
      styleTag.id = THEME_STYLE_ID
      styleTag.dataset.plugin = 'dsh-markdown-enhanced-preview'
      document.head.appendChild(styleTag)
    }
    styleTag.textContent = buildThemeCss(activeTheme)
  }, [activeTheme])

  const frontmatter = React.useMemo(() => splitFrontmatter(text), [text])
  const sources = React.useMemo(() => extractCitationSources(text, frontmatter), [text, frontmatter])
  const body = frontmatter?.body ?? text

  const citationTooltip = t('citation.tooltip')
  const missingTooltip = t('citation.missing')
  const transformed = React.useMemo(
    () => applyCitationLinks(body, { sources, tooltip: citationTooltip, missingTooltip }),
    [body, sources, citationTooltip, missingTooltip],
  )
  const baseUri = typeof document === 'undefined' ? 'http://localhost/' : document.baseURI
  const markstreamText = React.useMemo(
    () => rewriteLocalImages(transformed, absolutePath, baseUri),
    [transformed, absolutePath, baseUri],
  )
  const dshText = React.useMemo(() => rewriteDshAnchorLinks(transformed), [transformed])

  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const [headings, setHeadings] = React.useState<HeadingItem[]>([])
  const [tocOpen, setTocOpen] = React.useState(false)
  const [activeHeadingIndex, setActiveHeadingIndex] = React.useState(0)
  const [lightboxSrc, setLightboxSrc] = React.useState<string | null>(null)
  const [toast, setToast] = React.useState<string | null>(null)
  const toastTimer = React.useRef<number | null>(null)
  const lightboxCloseRef = React.useRef<HTMLButtonElement | null>(null)
  const tocToggleRef = React.useRef<HTMLButtonElement | null>(null)
  const tocControlsRef = React.useRef<HTMLDivElement | null>(null)
  const tocPanelRef = React.useRef<HTMLElement | null>(null)
  const activeTocItemRef = React.useRef<HTMLButtonElement | null>(null)
  const tocPanelId = React.useId()

  const showToast = React.useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  React.useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
  }, [])

  // Keep the outline in sync with whichever engine rendered the body.
  React.useEffect(() => {
    const root = contentRef.current
    if (root === null) return
    const collect = (): void => {
      const next = collectHeadings(root)
      setHeadings(previous => (sameHeadings(previous, next) ? previous : next))
    }
    collect()
    const observer = new MutationObserver(collect)
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['open'],
    })
    return () => observer.disconnect()
  }, [effectiveEngine, transformed])

  React.useEffect(() => {
    if (headings.length === 0 && tocOpen) setTocOpen(false)
  }, [headings.length, tocOpen])

  // Close the outline like a menu: outside click or Escape, returning focus to
  // the toggle when Escape was pressed from inside the outline.
  React.useEffect(() => {
    if (!tocOpen) return
    const controls = tocControlsRef.current
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (controls !== null && target instanceof Node && controls.contains(target)) return
      setTocOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      const active = document.activeElement
      setTocOpen(false)
      if (active instanceof Node && controls?.contains(active)) tocToggleRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [tocOpen])

  // When the outline opens, reveal its current item; while it stays open,
  // follow the active heading in the panel without stealing focus.
  React.useEffect(() => {
    if (!tocOpen) return
    const frame = window.requestAnimationFrame(() => {
      const panel = tocPanelRef.current
      const active = activeTocItemRef.current
      if (panel === null || active === null) return
      const panelRect = panel.getBoundingClientRect()
      const activeRect = active.getBoundingClientRect()
      if (activeRect.top < panelRect.top) {
        panel.scrollTop -= panelRect.top - activeRect.top + 6
      } else if (activeRect.bottom > panelRect.bottom) {
        panel.scrollTop += activeRect.bottom - panelRect.bottom + 6
      }
      if (document.activeElement === tocToggleRef.current) active.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [tocOpen, activeHeadingIndex, headings.length])

  // Follow the section currently nearest the top of the host scroll container.
  // The host owns the scroll container; use the same 100px line as the
  // markdown-editor outline and fall back to the last heading at the bottom.
  React.useEffect(() => {
    const root = contentRef.current
    const scroller = root?.closest('[data-textpreview-body]') as HTMLElement | null
    if (root === null || scroller === null || headings.length === 0) {
      setActiveHeadingIndex(0)
      return
    }

    let frame: number | null = null
    const update = (): void => {
      frame = null
      const scrollerRect = scroller.getBoundingClientRect()
      const tops = headings.map(item => (
        item.element.isConnected
          ? item.element.getBoundingClientRect().top - scrollerRect.top
          : Number.NaN
      ))
      const atBottom = scroller.scrollHeight > scroller.clientHeight + 2
        && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      const next = pickActiveHeadingIndex(tops, { atBottom })
      setActiveHeadingIndex(previous => (previous === next ? previous : next))
    }
    const schedule = (): void => {
      if (frame === null) frame = window.requestAnimationFrame(update)
    }

    scroller.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      scroller.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [headings, effectiveEngine, transformed])

  React.useEffect(() => {
    if (lightboxSrc === null) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    lightboxCloseRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setLightboxSrc(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (previous !== null && previous.isConnected) previous.focus()
    }
  }, [lightboxSrc])

  const scrollToHeading = React.useCallback((heading: HeadingItem): void => {
    const element = heading.element
    if (element.isConnected) {
      const scroller = contentRef.current?.closest('[data-textpreview-body]') as HTMLElement | null
      if (scroller !== null) {
        const top = element.getBoundingClientRect().top
          - scroller.getBoundingClientRect().top
          + scroller.scrollTop - 44
        scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      } else {
        element.scrollIntoView({ block: 'start', behavior: 'smooth' })
      }
    }
  }, [])

  const jumpToHeading = React.useCallback((heading: HeadingItem): void => {
    scrollToHeading(heading)
    setTocOpen(false)
  }, [scrollToHeading])

  const handleTocKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.mep-toc-item'))
    if (items.length === 0) return
    event.preventDefault()
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    let next = current
    if (event.key === 'ArrowDown') next = current < 0 ? 0 : Math.min(items.length - 1, current + 1)
    else if (event.key === 'ArrowUp') next = current < 0 ? items.length - 1 : Math.max(0, current - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    items[next]?.focus()
  }

  const jumpToHash = React.useCallback((hash: string): boolean => {
    const titles = headings.map(item => item.title)
    let index = findHeadingIndexByHash(hash, titles)

    if (index === -1) {
      const raw = hash.replace(/^#/u, '').trim()
      let decoded = raw
      try {
        decoded = decodeURIComponent(raw)
      } catch {
        // Keep the raw fragment when decoding fails.
      }
      index = headings.findIndex((item) => {
        const element = item.element
        const name = element.getAttribute('name')
        return element.id === decoded
          || element.id === raw
          || name === decoded
          || name === raw
      })
    }

    const heading = index >= 0 ? headings[index] : undefined
    if (heading === undefined) return false
    scrollToHeading(heading)
    return true
  }, [headings, scrollToHeading])

  const handleClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const target = event.target instanceof Element ? event.target : null
    if (target === null) return
    const root = contentRef.current
    if (root === null) return

    // markstream-vue prevents the default action of its own image click while
    // emitting no visible result, so an image must be handled before honoring
    // defaultPrevented. Host Markdown images have no click handler of their own.
    const image = target.closest('img')
    if (image !== null && root.contains(image) && image.closest('a') === null) {
      const src = image.getAttribute('src') ?? ''
      if (src !== '') {
        event.preventDefault()
        setLightboxSrc(src)
        return
      }
    }

    if (event.defaultPrevented) return

    const anchor = target.closest('a')
    if (anchor !== null && root.contains(anchor)) {
      const href = anchor.getAttribute('href') ?? ''
      const match = /dsh-citation=(\d+)/u.exec(href)
      if (match !== null) {
        event.preventDefault()
        event.stopPropagation()
        const url = sources[Number(match[1]) - 1]
        if (url !== undefined) {
          window.open(url, '_blank', 'noopener,noreferrer')
        } else {
          showToast(t('citation.missing'))
        }
        return
      }
      const hash = href.startsWith('#') ? href : dshAnchorHash(href)
      if (hash !== null && jumpToHash(hash)) {
        event.preventDefault()
        return
      }
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    if (event.defaultPrevented) return
    const target = event.target
    if (!(target instanceof HTMLImageElement)) return
    const root = contentRef.current
    if (root === null || !root.contains(target) || target.closest('a') !== null) return
    const src = target.getAttribute('src') ?? ''
    if (src === '') return
    event.preventDefault()
    setLightboxSrc(src)
  }

  if (content.kind !== 'text') return null

  const markstreamNode = (
    <MarkstreamEngine text={markstreamText} streaming={streaming} dark={effectiveDark} t={t} />
  )
  const dshFallback = (
    <>
      <div className="mep-engine-note" role="status">
        {t('engine.fallback', { reason: t('engine.reason.renderError') })}
      </div>
      {markstreamNode}
    </>
  )
  const engineNode = effectiveEngine === 'dsh'
    ? (
      <EngineErrorBoundary key="dsh" fallback={dshFallback}>
        <DshEngine text={dshText} streaming={streaming} dark={effectiveDark} absolutePath={absolutePath} t={t} />
      </EngineErrorBoundary>
    )
    : markstreamNode

  return (
    <div
      className="mep-document"
      data-mep-root
      data-mep-theme={activeTheme?.id}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {engine === 'dsh' && !dshAvailable
        ? (
          <div className="mep-engine-note" role="status">
            {t('engine.fallback', { reason: getPrimitivesFailure() ?? t('engine.reason.unavailable') })}
          </div>
        )
        : null}

      {headings.length > 0
        ? (
          <div className="mep-toc-bar">
            <div className="mep-toc-controls" ref={tocControlsRef}>
              <button
                type="button"
                className="mep-toc-toggle"
                ref={tocToggleRef}
                aria-expanded={tocOpen}
                aria-controls={tocOpen ? tocPanelId : undefined}
                aria-label={t('toc.label')}
                onClick={() => setTocOpen(open => !open)}
              >
                {t('toc.label')}
                <span aria-hidden="true">{tocOpen ? '▴' : '▾'}</span>
              </button>
              {tocOpen
                ? (
                  <nav
                    id={tocPanelId}
                    ref={tocPanelRef}
                    className="mep-toc-panel"
                    aria-label={t('toc.label')}
                    onKeyDown={handleTocKeyDown}
                  >
                    {headings.map((item, index) => (
                      <button
                        key={`${item.level}-${item.title}-${index}`}
                        type="button"
                        className={`mep-toc-item${index === activeHeadingIndex ? ' is-active' : ''}`}
                        ref={index === activeHeadingIndex ? activeTocItemRef : undefined}
                        style={{ paddingLeft: `${6 + (item.level - 1) * 10}px` }}
                        title={item.title}
                        aria-current={index === activeHeadingIndex ? 'location' : undefined}
                        onClick={() => jumpToHeading(item)}
                      >
                        {item.title}
                      </button>
                    ))}
                  </nav>
                )
                : null}
            </div>
          </div>
        )
        : null}

      {frontmatter !== undefined ? <FrontmatterBox source={frontmatter.source} /> : null}

      <div className="mep-content" ref={contentRef} data-mep-content>
        {engineNode}
      </div>

      {toast !== null ? <div className="mep-toast" role="status">{toast}</div> : null}

      {lightboxSrc !== null
        ? createPortal(
            <div
              className="mep-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={t('image.dialog')}
              onClick={() => setLightboxSrc(null)}
            >
              <button
                type="button"
                className="mep-lightbox-close"
                ref={lightboxCloseRef}
                aria-label={t('image.close')}
                onClick={(event) => {
                  event.stopPropagation()
                  setLightboxSrc(null)
                }}
              >
                ×
              </button>
              <img
                className="mep-lightbox-img"
                src={lightboxSrc}
                alt=""
                onClick={(event) => event.stopPropagation()}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
