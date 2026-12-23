/**
 * DSH renderer engine.
 *
 * Uses the host's own `MarkdownText` so the result matches the built-in
 * Markdown preview (GFM, KaTeX, code highlighting, security rules). The
 * `MarkdownDelegateProvider` adds only fence delegation: Mermaid and PlantUML
 * become diagrams, while every other fence keeps the host's built-in math/code
 * renderers. A `renderCode` delegate replaces the built-in fence seat for all
 * fenced languages, so the fallback branch must reproduce the built-in rules.
 */
import * as React from 'react'
import { getPrimitives } from './primitives'
import { MermaidBlock } from './MermaidBlock'
import { PlantUmlBlock } from './PlantUmlBlock'
import { markdownImageUrl } from './markdownImageUrl'
import { HtmlBlock } from './DshHtmlBlock'
import { HTML_FENCE_LANG, HTML_FENCE_META, transformDshHtml } from './dshHtml'
import type { Translator } from './types'

type FenceInfo = {
  readonly lang: string
  readonly code: string
  readonly streaming: boolean
  readonly meta?: string
}

/** Minimal stand-in if a host release omits the optional FenceCodeBlock export. */
function PlainFenceCodeBlock({ lang, code }: { lang?: string; code: string }): React.ReactElement {
  return (
    <pre data-mep-fallback-code={lang ?? ''}>
      <code className={lang === undefined ? undefined : `language-${lang}`}>{code}</code>
    </pre>
  )
}

export function DshEngine({ text, streaming, dark, absolutePath, t }: {
  text: string
  streaming: boolean
  dark: boolean
  absolutePath: string | undefined
  t: Translator
}): React.ReactElement | null {
  const primitives = getPrimitives()
  if (primitives === null) return null

  const { MarkdownText, MarkdownDelegateProvider, FenceCodeBlock, FenceMathBlock } = primitives as any
  const baseUri = typeof document === 'undefined' ? 'http://localhost/' : document.baseURI

  const pathImages = React.useMemo(
    () => ({ resolve: (value: string) => markdownImageUrl(baseUri, absolutePath, value) }),
    [absolutePath, baseUri],
  )

  const codeLabels = React.useMemo(() => ({
    copyLabel: t('code.copy'),
    copiedLabel: t('code.copied'),
    toolbarLabels: {
      codeLabel: t('code.block'),
      wrapLabel: t('code.wrap'),
      unwrapLabel: t('code.unwrap'),
    },
  }), [t])

  const labels = React.useMemo(() => ({
    code: codeLabels,
    footnotes: t('footnotes'),
  }), [codeLabels, t])

  // The host renderer treats raw HTML as plain text. Wrap real HTML regions in
  // a private fence so `renderCode` below can build safe React elements while
  // ordinary Markdown still goes through the host parser.
  const htmlText = React.useMemo(() => transformDshHtml(text), [text])

  const renderCode = React.useCallback((fence: FenceInfo) => {
    const { lang, code, streaming: fenceStreaming, meta } = fence
    const hasFenceCodeBlock = FenceCodeBlock !== undefined && FenceCodeBlock !== null
    const hasFenceMathBlock = FenceMathBlock !== undefined && FenceMathBlock !== null
    // Built-in fallback: an unchanged fence seat uses the host's own blocks.
    const sourceBlock = (langName: string): React.ReactNode => (
      hasFenceCodeBlock
        ? <FenceCodeBlock lang={langName} code={code} streaming={fenceStreaming} labels={codeLabels} />
        : <PlainFenceCodeBlock lang={langName} code={code} />
    )

    // Our HTML fences are only emitted for complete HTML regions, so their
    // embedded Markdown can settle immediately even if later text is still
    // streaming.
    if (lang === HTML_FENCE_LANG && meta?.trim() === HTML_FENCE_META) {
      return (
        <HtmlBlock
          source={code}
          streaming={false}
          MarkdownText={MarkdownText}
          labels={labels}
          pathImages={pathImages}
          baseUri={baseUri}
          documentPath={absolutePath}
        />
      )
    }

    if (lang === 'mermaid' && !fenceStreaming) {
      return <MermaidBlock code={code} dark={dark} fallback={sourceBlock(lang)} t={t} />
    }
    if ((lang === 'plantuml' || lang === 'puml') && !fenceStreaming) {
      return <PlantUmlBlock code={code} fallback={sourceBlock(lang)} t={t} />
    }
    // A math fence is rendered by the host only once settled; while streaming it
    // stays literal through the code block, matching MarkdownFenceSeat.
    if (lang === 'math' && !fenceStreaming && hasFenceMathBlock) {
      return <FenceMathBlock code={code} />
    }
    return hasFenceCodeBlock
      ? <FenceCodeBlock lang={lang} code={code} streaming={fenceStreaming} labels={codeLabels} />
      : <PlainFenceCodeBlock lang={lang} code={code} />
  }, [absolutePath, baseUri, codeLabels, dark, FenceCodeBlock, FenceMathBlock, labels, MarkdownText, pathImages, t])

  return (
    <div className="mep-engine mep-engine-dsh">
      <MarkdownDelegateProvider renderCode={renderCode}>
        <MarkdownText
          text={htmlText}
          streaming={streaming}
          labels={labels}
          pathImages={pathImages}
        />
      </MarkdownDelegateProvider>
    </div>
  )
}
