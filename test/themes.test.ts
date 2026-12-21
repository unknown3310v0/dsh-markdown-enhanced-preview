import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildThemeCss,
  DEFAULT_THEME_ID,
  getThemeById,
  getThemesByMode,
  THEMES,
} from '../src/client/themes'
import { resolveEffectiveThemeId } from '../src/client/themePreferences'

test('imports all One Markdown light and dark themes with unique ids', () => {
  const light = getThemesByMode('light')
  const dark = getThemesByMode('dark')
  assert.equal(light.length, 11)
  assert.equal(dark.length, 21)
  assert.equal(THEMES.length, 32)

  const ids = new Set(THEMES.map(theme => theme.id))
  assert.equal(ids.size, THEMES.length)
  const names = new Set(THEMES.map(theme => theme.name))
  assert.equal(names.size, THEMES.length)
  assert.ok(!ids.has(DEFAULT_THEME_ID))

  for (const theme of THEMES) {
    assert.match(theme.id, /^[a-z0-9-]+$/u)
    assert.ok(theme.name.trim().length > 0)
    assert.match(theme.palette.bg, /^#[0-9a-f]{6,8}$/u)
    assert.match(theme.palette.text, /^#[0-9a-f]{6,8}$/u)
    assert.equal(getThemeById(theme.id), theme)
  }
})

test('getThemeById returns undefined for default or unknown ids', () => {
  assert.equal(getThemeById(DEFAULT_THEME_ID), undefined)
  assert.equal(getThemeById(null), undefined)
  assert.equal(getThemeById(undefined), undefined)
  assert.equal(getThemeById('nonexistent-theme'), undefined)
})

test('buildThemeCss scopes rules strictly to the preview container', () => {
  const dracula = getThemeById('dracula')
  assert.ok(dracula !== undefined)
  const css = buildThemeCss(dracula)
  assert.ok(css.includes('.mep-document[data-mep-root][data-mep-theme="dracula"]'))
  assert.ok(css.includes('[data-textpreview-body]:has(.mep-document[data-mep-root][data-mep-theme="dracula"])'))
  assert.ok(css.includes('--om-bg:'))
  assert.ok(css.includes('--om-ul:'))
  assert.ok(css.includes('li::marker'))
  assert.ok(css.includes(':not(pre) > code:not(pre *)'))
  assert.ok(css.includes(dracula.palette.bg))
  assert.ok(css.includes(dracula.palette.h1))
  assert.ok(css.includes(dracula.palette.link))
  assert.ok(css.includes('--dsw-alias-bg-base:'))
  assert.ok(!css.includes('html,body'))
})

test('all themes have valid palette values and scoped CSS', () => {
  for (const theme of THEMES) {
    for (const [key, value] of Object.entries(theme.palette)) {
      assert.match(value, value === '' ? /^$/u : /^#[0-9a-fA-F]{6}$/u, `${theme.id}.${key}`)
    }
    const css = buildThemeCss(theme)
    assert.ok(css.includes(`.mep-document[data-mep-root][data-mep-theme="${theme.id}"]`))
    assert.ok(css.includes(`[data-textpreview-body]:has(.mep-document[data-mep-root][data-mep-theme="${theme.id}"])`))
    assert.ok(!css.includes('html,body'))
  }
})

test('theme CSS leaves typography to the host markdown renderer', () => {
  for (const theme of THEMES) {
    const css = buildThemeCss(theme)
    assert.doesNotMatch(css, /\bfont(?:-family|-size|-weight)?\s*:/iu)
    assert.doesNotMatch(css, /\bline-height\s*:/iu)
  }
})

test('resolveEffectiveThemeId prioritizes transient hover preview over saved choices', () => {
  const saved = { light: 'solarized-light', dark: 'dracula', preview: null }
  assert.equal(resolveEffectiveThemeId(saved, false), 'solarized-light')
  assert.equal(resolveEffectiveThemeId(saved, true), 'dracula')

  const previewingLightInDark = {
    light: 'solarized-light',
    dark: 'dracula',
    preview: { mode: 'light' as const, id: 'sakura' },
  }
  assert.equal(resolveEffectiveThemeId(previewingLightInDark, true), 'sakura')
  assert.equal(resolveEffectiveThemeId(previewingLightInDark, false), 'sakura')

  const previewingDefault = {
    light: 'solarized-light',
    dark: 'dracula',
    preview: { mode: 'dark' as const, id: DEFAULT_THEME_ID },
  }
  assert.equal(resolveEffectiveThemeId(previewingDefault, true), DEFAULT_THEME_ID)
})
