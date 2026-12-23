/**
 * Styles for the enhanced document body and its toolbar control.
 *
 * Every colour comes from a host theme token (`--dsw-alias-*`), so light/dark
 * switching follows the application. markstream-vue's own stylesheet is
 * injected separately from the bundled CSS text; this sheet only overrides the
 * parts that must match the DSH document palette.
 */
export const STYLE_ID = 'dsh-markdown-enhanced-preview/styles'
export const MARKSTREAM_STYLE_ID = 'dsh-markdown-enhanced-preview/markstream'

export const CSS = `
.mep-document {
  min-width: 0;
  padding: 10px 12px;
  font-family: var(--dsw-font, inherit);
  color: var(--dsw-alias-label-primary);
  white-space: normal;
}

/* ---------- toolbar action (inside the document header) ---------- */
.mep-toolbar {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.mep-tool {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  padding: 4px 8px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.mep-tool:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.mep-tool:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mep-tool:disabled { opacity: 0.6; cursor: default; }
.mep-tool:disabled:hover { background: transparent; color: var(--dsw-alias-label-secondary); }
.mep-tool-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
}
.mep-tool-icon.is-active {
  color: var(--dsw-alias-brand-primary);
}

/* ---------- theme picker popover (matches native DSH MenuSurface) ---------- */
.mep-theme-popover {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: 248px;
  max-height: min(420px, 70vh);
  display: flex;
  flex-direction: column;
  padding: 4px;
  border: 0;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-1));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  color: var(--dsw-alias-label-primary);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent, 0 10px 28px rgba(0, 0, 0, 0.24));
  font-family: var(--dsw-font, inherit);
}
.mep-theme-popover-native {
  background: transparent;
  backdrop-filter: none;
}
.mep-theme-header {
  padding: 2px 2px 6px;
}
.mep-theme-segmented {
  display: grid !important;
  width: 100%;
  box-sizing: border-box;
}
.mep-theme-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 3px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-interactive-bg-hover);
}
.mep-theme-tab {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  height: 28px;
  padding: 0 12px;
  border-radius: var(--dsw-radius-sm, 6px);
  cursor: pointer;
}
.mep-theme-tab:hover { color: var(--dsw-alias-label-primary); }
.mep-theme-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mep-theme-tab.is-active {
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-soft, none);
}
.mep-theme-list {
  flex: 1 1 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, var(--dsw-alias-border-l2)) transparent;
}
.mep-theme-panel {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.mep-theme-list::-webkit-scrollbar { width: 5px; }
.mep-theme-list::-webkit-scrollbar-track { background: transparent; }
.mep-theme-list::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2, var(--dsw-alias-border-l2));
  border-radius: 999px;
}
.mep-theme-list::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2, var(--dsw-alias-border-l2));
}
.mep-theme-separator {
  height: 1px;
  margin: 4px 10px;
  background: var(--dsw-alias-border-l1);
}
.mep-theme-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 34px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  padding: 6px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  text-align: left;
  cursor: pointer;
}
.mep-theme-item:hover,
.mep-theme-item:focus-visible {
  background: var(--dsw-alias-interactive-bg-hover);
  outline: none;
}
.mep-theme-swatch {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 20px;
  height: 14px;
  border-radius: 4px;
  border: 0.5px solid var(--dsw-alias-border-l2);
}
.mep-theme-swatch-default {
  background: linear-gradient(135deg, var(--dsw-alias-bg-base) 50%, var(--dsw-alias-bg-layer-2) 50%);
}
.mep-theme-swatch-dot {
  width: 4px;
  height: 4px;
  border-radius: 999px;
}
.mep-theme-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mep-theme-check {
  flex: 0 0 auto;
  color: var(--dsw-alias-label-primary);
}
.mep-theme-hint {
  margin-top: 4px;
  padding: 6px 10px 4px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}

.mep-toc-bar {
  position: sticky;
  top: 0;
  /* Above the host CodeBlock sticky banner (z-index: 6) and markstream layers. */
  z-index: 60;
  display: flex;
  justify-content: flex-end;
  margin-bottom: 4px;
  pointer-events: none;
}
.mep-toc-controls { position: relative; pointer-events: auto; }
/* DSH drops relative hash links; the marker scheme re-enables them. Hide the
 * host's external-link glyph on these internal anchors. */
.mep-document a[href^="dsh-markdown-anchor://heading/"] > svg:first-child { display: none; }
.mep-toc-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  padding: 3px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.mep-toc-toggle:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.mep-toc-toggle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mep-toc-panel {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 61;
  min-width: 160px;
  max-width: min(280px, 70vw);
  max-height: 50vh;
  overflow: auto;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
}
.mep-toc-item {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 13px;
  line-height: 22px;
  padding: 4px 8px;
  border-radius: 4px;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mep-toc-item:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.mep-toc-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mep-toc-item.is-active {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}

/* ---------- frontmatter ---------- */
.mep-frontmatter {
  margin: 0 0 16px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.mep-frontmatter-row { display: flex; gap: 8px; padding: 1px 0; }
.mep-frontmatter-key {
  flex: 0 0 auto;
  color: var(--dsw-alias-label-secondary);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.mep-frontmatter-value { flex: 1 1 auto; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.mep-frontmatter-source {
  margin: 0;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  white-space: pre-wrap;
}

/* ---------- engines / diagram blocks ---------- */
.mep-content { min-width: 0; white-space: normal; }
.mep-empty { color: var(--dsw-alias-label-secondary); font-size: 13px; padding: 10px 0; }
.mep-engine-note { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; padding: 2px 0 8px; }
.mep-diagram { margin: 8px 0; max-width: 100%; overflow: auto; }
.mep-diagram svg { display: block; max-width: 100%; height: auto; }
.mep-diagram-plantuml img { display: block; max-width: 100%; height: auto; margin: 0 auto; border-radius: 6px; }
.mep-diagram-loading { color: var(--dsw-alias-label-secondary); font-size: 12px; padding: 6px 0; }
.mep-diagram-failure { margin: 8px 0; }
.mep-diagram-note { color: var(--dsw-alias-state-warn-primary); font-size: 12px; line-height: 1.5; padding: 2px 0 4px; }

/* ---------- citation links (ordinary Markdown links with our fragment) ---------- */
.mep-content a[href*="dsh-citation="] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.35em;
  height: 1.35em;
  padding: 0 0.25em;
  margin: 0 0.1em;
  vertical-align: text-bottom;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-brand-primary);
  font-size: 0.78em;
  line-height: 1;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.mep-content a[href*="dsh-citation="]:hover { background: var(--dsw-alias-bg-layer-2); }

/* ---------- toast / image lightbox ---------- */
.mep-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 10001;
  transform: translateX(-50%);
  padding: 8px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
}
.mep-lightbox {
  position: fixed;
  inset: 0;
  z-index: 10002;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.72);
  cursor: zoom-out;
}
.mep-lightbox-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  cursor: default;
}
.mep-lightbox-close {
  position: absolute;
  top: 12px;
  right: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.mep-lightbox-close:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }

/* ---------- raw HTML blocks in the DSH engine ---------- */
.mep-html-block { min-width: 0; }
.mep-html-markdown-block { min-width: 0; }
.mep-html-block .mep-html-paragraph { margin: 0; }
.mep-html-inline-md { display: inline; }
.mep-html-inline-md > div { display: inline; font: inherit; color: inherit; }
.mep-document .mep-html-inline-md > div > p { display: inline; margin: 0; }
.mep-html-block [data-mep-html="details"] {
  margin: 0;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
}
.mep-html-block [data-mep-html="details"] [data-mep-html="details"] { margin: 8px 0; }
.mep-html-block [data-mep-html="details"] > summary {
  padding: 7px 12px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  line-height: 1.5;
  list-style-position: inside;
  cursor: pointer;
}
.mep-html-block [data-mep-html="details"] > summary:hover { background: var(--dsw-alias-bg-layer-2); }
.mep-html-block [data-mep-html="details"] > summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.mep-html-block [data-mep-html="details"][open] > summary {
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.mep-html-details-body { min-width: 0; padding: 4px 12px 10px; }
.mep-html-details-body > :first-child { margin-top: 0; }
.mep-html-details-body > :last-child { margin-bottom: 0; }
.mep-html-details-body > .mep-html-markdown-block > div > :first-child { margin-top: 0; }
.mep-html-details-body > .mep-html-markdown-block > div > :last-child { margin-bottom: 0; }
.mep-html-block [data-mep-html="p"] { margin: 16px 0; }
.mep-html-block [data-mep-html="blockquote"] {
  margin: 16px 0 0;
  padding-left: 14px;
  border-left: 2px solid var(--dsw-alias-label-caption);
  color: var(--dsw-alias-label-primary);
}
.mep-html-block [data-mep-html="h1"] { font: var(--dsw-font-markdown-h1); margin: 32px 0 16px; }
.mep-html-block [data-mep-html="h2"] { font: var(--dsw-font-markdown-h2); margin: 32px 0 16px; }
.mep-html-block [data-mep-html="h3"] { font: var(--dsw-font-markdown-h3); margin: 32px 0 16px; }
.mep-html-block [data-mep-html="h4"] { font: var(--dsw-font-markdown-h4); margin: 16px 0; }
.mep-html-block [data-mep-html="h5"],
.mep-html-block [data-mep-html="h6"] { font: var(--dsw-font-markdown-base-strong); margin: 16px 0; }
.mep-html-block [data-mep-html="ul"],
.mep-html-block [data-mep-html="ol"] { margin: 16px 0; padding-left: 18px; }
.mep-html-block [data-mep-html="li"] { margin-top: 6px; }
.mep-html-block [data-mep-html="li"]:first-child { margin-top: 0; }
.mep-html-block [data-mep-html="hr"] {
  height: 0.5px;
  margin: 32px 0;
  border: 0;
  background: var(--dsw-alias-border-l2);
}
.mep-html-block [data-mep-html="pre"] {
  margin: 16px 0;
  padding: 10px 12px;
  overflow: auto;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.mep-html-block [data-mep-html="code"] {
  padding: 0.15em 0.35em;
  border-radius: 4px;
  background: var(--dsw-alias-markdown-inline-code, var(--dsw-alias-bg-layer-2));
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.9em;
}
.mep-html-block [data-mep-html="pre"] [data-mep-html="code"] {
  padding: 0;
  border-radius: 0;
  background: transparent;
  font-size: inherit;
}
.mep-html-block [data-mep-html="table"] {
  width: max-content;
  min-width: 100%;
  margin: 16px 0;
  border-collapse: collapse;
  font-size: inherit;
}
.mep-html-table-wrap {
  max-width: 100%;
  margin: 16px 0;
  overflow-x: auto;
}
.mep-html-table-wrap:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 2px;
}
.mep-html-table-wrap > [data-mep-html="table"] { width: 100%; margin: 0; }
.mep-html-block [data-mep-html="th"],
.mep-html-block [data-mep-html="td"] {
  padding: 10px 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  text-align: start;
  vertical-align: top;
}
.mep-html-block [data-mep-html="th"] {
  background: var(--dsw-alias-bg-layer-1);
  font: var(--dsw-font-markdown-table-head);
}
.mep-html-block [data-mep-html="td"] { font: var(--dsw-font-markdown-table); }
.mep-html-block [data-mep-html="img"] {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  vertical-align: middle;
}
.mep-html-block [data-mep-html="mark"] {
  padding: 0 0.2em;
  border-radius: 0.2em;
  background: var(--dsw-alias-markdown-inline-code, var(--dsw-alias-bg-layer-2));
  color: inherit;
}
.mep-html-block [data-mep-html="kbd"] {
  padding: 0 0.35em;
  border: 1px solid var(--dsw-alias-border-l2);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-layer-2);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.88em;
}
.mep-html-block [data-mep-html="a"][href] {
  color: var(--dsw-alias-link, var(--dsw-alias-brand-primary));
  text-decoration: none;
}
.mep-html-block [data-mep-html="a"][href]:hover { text-decoration: underline; }
.mep-html-block [data-mep-html="center"] { text-align: center; }
.mep-html-block [data-mep-html="figcaption"] { color: var(--dsw-alias-label-secondary); font-size: 0.9em; }
.mep-html-block [data-mep-html="address"] { margin: 16px 0; font-style: italic; }

/* ---------- markstream-vue overrides (token-based) ---------- */
.mep-document .markstream-vue {
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-markdown-base);
  word-break: break-word;
  /* markstream-vue ships fixed rem/unitless typography variables. Bind them
   * back to the DSH font tokens so the host content-size setting is respected. */
  --ms-font-sans: var(--dsw-font-family, ui-sans-serif, system-ui, sans-serif);
  --ms-font-mono: var(--dsw-font-markdown-code-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  --ms-text-body: var(--dsw-font-markdown-base-font-size, var(--dsh-content-font-size, 14px));
  --ms-leading-body: var(--dsw-font-markdown-base-line-height, 1.75);
  --ms-text-h1: var(--dsw-font-markdown-h1-font-size, 2.25rem);
  --ms-text-h2: var(--dsw-font-markdown-h2-font-size, 1.5rem);
  --ms-text-h3: var(--dsw-font-markdown-h3-font-size, 1.25rem);
  --ms-text-h4: var(--dsw-font-markdown-h4-font-size, 1rem);
  --ms-text-h5: var(--dsw-font-markdown-base-font-size, 1rem);
  --ms-text-h6: var(--dsw-font-markdown-base-font-size, 1rem);
  --ms-leading-h1: var(--dsw-font-markdown-h1-line-height, 1.2);
  --ms-leading-h2: var(--dsw-font-markdown-h2-line-height, 1.35);
  --ms-leading-h3: var(--dsw-font-markdown-h3-line-height, 1.5);
  --ms-weight-h1: var(--dsw-font-markdown-h1-font-weight, 700);
  --ms-weight-h2: var(--dsw-font-markdown-h2-font-weight, 600);
  --ms-weight-h3: var(--dsw-font-markdown-h3-font-weight, 600);
  --ms-weight-h4: var(--dsw-font-markdown-h4-font-weight, 600);
  --ms-text-label: var(--dsh-content-font-size-secondary, 13px);
}
.mep-document .markstream-vue h1,
.mep-document .markstream-vue h2,
.mep-document .markstream-vue h3,
.mep-document .markstream-vue h4 {
  color: var(--dsw-alias-label-primary);
  margin: 1.2em 0 0.5em;
}
.mep-document .markstream-vue h1 { font: var(--dsw-font-markdown-h1); }
.mep-document .markstream-vue h2 {
  font: var(--dsw-font-markdown-h2);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  padding-bottom: 0.25em;
}
.mep-document .markstream-vue h3 { font: var(--dsw-font-markdown-h3); }
.mep-document .markstream-vue h4 { font: var(--dsw-font-markdown-h4); }
.mep-document .markstream-vue h5,
.mep-document .markstream-vue h6 { font: var(--dsw-font-markdown-base-strong); }
.mep-document .markstream-vue p,
.mep-document .markstream-vue li { color: var(--dsw-alias-label-primary); }
.mep-document .markstream-vue a { color: var(--dsw-alias-brand-primary); }
.mep-document .markstream-vue blockquote {
  border-left: 3px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  margin: 0.8em 0;
  padding: 0.2em 1em;
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 0 6px 6px 0;
}
.mep-document .markstream-vue code {
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 4px;
  padding: 0.15em 0.35em;
  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.92em;
}
.mep-document .markstream-vue pre {
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  padding: 10px 12px;
  overflow: auto;
}
.mep-document .markstream-vue pre code { background: transparent; padding: 0; }
.mep-document .markstream-vue table {
  border-collapse: collapse;
  margin: 0.8em 0;
  display: block;
  overflow: auto;
  max-width: 100%;
}
.mep-document .markstream-vue th,
.mep-document .markstream-vue td {
  border: 1px solid var(--dsw-alias-border-l1);
  padding: 6px 10px;
}
.mep-document .markstream-vue th {
  background: var(--dsw-alias-bg-layer-1);
  font-weight: 600;
}
.mep-document .markstream-vue hr {
  border: none;
  border-top: 1px solid var(--dsw-alias-border-l1);
  margin: 1.4em 0;
}
.mep-document .markstream-vue img {
  max-width: 100%;
  border-radius: 6px;
}
`
