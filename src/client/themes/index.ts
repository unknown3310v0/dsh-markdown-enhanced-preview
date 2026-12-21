import { THEMES, type PreviewTheme, type ThemeMode } from './data'

export { THEMES, type PreviewTheme, type ThemeMode, type ThemePalette } from './data'
export { buildThemeCss, mixHex, THEME_STYLE_ID, withAlpha } from './css'

export const DEFAULT_THEME_ID = 'default'

const THEME_BY_ID = new Map<string, PreviewTheme>(THEMES.map(theme => [theme.id, theme]))

export function getThemeById(id: string | null | undefined): PreviewTheme | undefined {
  if (!id || id === DEFAULT_THEME_ID) return undefined
  return THEME_BY_ID.get(id)
}

export function getThemesByMode(mode: ThemeMode): readonly PreviewTheme[] {
  return THEMES.filter(theme => theme.mode === mode)
}
