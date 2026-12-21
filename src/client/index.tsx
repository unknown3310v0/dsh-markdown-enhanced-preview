/**
 * Client half: register an enhanced Markdown document renderer for the right
 * sidebar file preview.
 *
 * The host's document preview owns the text tab, file loading, paging, refresh
 * and scroll state. This plugin contributes:
 *   - a document preview implementation (extension priority, becomes the
 *     default for .md/.markdown while the built-in viewer stays selectable);
 *   - its body in the keyed `sidebar.right.tab.document` slot;
 *   - a renderer-specific toolbar button in `sidebar.right.tab.document.action`
 *     that switches the base engine between DSH and markstream-vue.
 */
import markstreamCss from 'markstream-vue/index.css'
import { DocumentActions } from './DocumentActions'
import { DocumentBody } from './DocumentBody'
import { en, zh } from './locales'
import { CSS, MARKSTREAM_STYLE_ID, STYLE_ID } from './styles'
import { THEME_STYLE_ID } from './themes'

export const name = 'dsh-markdown-enhanced-preview'
export const inject = ['slots', 'documentPreviews', 'locale']

const NS = 'markdownPreview'
const RENDERER_ID = 'dsh-markdown-enhanced-preview/enhanced'

type ClientContext = {
  effect: (fn: () => void | (() => void), label?: string) => void
  locale: {
    register: (ns: string, dicts: Record<string, Record<string, string>>) => () => void
    bind: (ns: string) => (key: string, vars?: Record<string, unknown>) => string
  }
  documentPreviews: {
    register: (definition: Record<string, unknown>) => () => void
  }
  slots: {
    inject: (key: string, callback: () => () => void) => () => void
    register: (options: Record<string, unknown>, component: unknown) => () => void
  }
}

/**
 * Inject the bundled markstream stylesheet and this plugin's token-based sheet.
 * Both tags are removed when the plugin unloads.
 */
function ensureStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  const created: HTMLStyleElement[] = []
  if (document.getElementById(MARKSTREAM_STYLE_ID) === null) {
    const base = document.createElement('style')
    base.id = MARKSTREAM_STYLE_ID
    base.dataset.plugin = 'dsh-markdown-enhanced-preview'
    base.textContent = markstreamCss
    document.head.appendChild(base)
    created.push(base)
  }
  if (document.getElementById(STYLE_ID) === null) {
    const own = document.createElement('style')
    own.id = STYLE_ID
    own.dataset.plugin = 'dsh-markdown-enhanced-preview'
    own.textContent = CSS
    document.head.appendChild(own)
    created.push(own)
  }
  return () => {
    for (const tag of created) tag.remove()
    document.getElementById(THEME_STYLE_ID)?.remove()
  }
}

export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'markdown-preview: dictionaries')
  ctx.effect(() => ensureStyles(), 'markdown-preview: styles')

  ctx.effect(() => ctx.documentPreviews.register({
    id: RENDERER_ID,
    extensions: ['md', 'markdown'],
    priority: 'extension',
    title: () => t('viewer.label'),
    loading: 'text-pages',
    wrap: false,
  }), 'markdown-preview: renderer metadata')

  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register(
    { name: 'sidebar.right.tab.document', key: RENDERER_ID, locale: NS },
    DocumentBody,
  )), 'markdown-preview: document body')

  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.action', () => ctx.slots.register(
    { name: 'sidebar.right.tab.document.action', key: RENDERER_ID, locale: NS },
    DocumentActions,
  )), 'markdown-preview: toolbar action')
}
