/**
 * Separate light/dark preview theme preferences + transient hover preview state.
 *
 * The chosen theme IDs persist in localStorage per mode (`light` / `dark`),
 * while hovering over a menu item sets an in-memory preview override so the
 * document body updates immediately without overwriting the saved choice.
 */
import * as React from 'react'
import { DEFAULT_THEME_ID, getThemeById, type ThemeMode } from './themes'

const LIGHT_STORAGE_KEY = 'dsh-markdown-enhanced-preview:theme:light'
const DARK_STORAGE_KEY = 'dsh-markdown-enhanced-preview:theme:dark'

export interface ThemeState {
  readonly light: string
  readonly dark: string
  readonly preview: { readonly mode: ThemeMode; readonly id: string } | null
}

function normalizeThemeId(raw: string | null, mode: ThemeMode): string {
  if (!raw || raw === DEFAULT_THEME_ID) return DEFAULT_THEME_ID
  const theme = getThemeById(raw)
  return theme !== undefined && theme.mode === mode ? theme.id : DEFAULT_THEME_ID
}

function readStored(key: string, mode: ThemeMode): string {
  try {
    return normalizeThemeId(window.localStorage.getItem(key), mode)
  } catch {
    return DEFAULT_THEME_ID
  }
}

let state: ThemeState = {
  light: readStored(LIGHT_STORAGE_KEY, 'light'),
  dark: readStored(DARK_STORAGE_KEY, 'dark'),
  preview: null,
}

const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function getThemeState(): ThemeState {
  return state
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setThemeForMode(mode: ThemeMode, id: string): void {
  const normalized = normalizeThemeId(id, mode)
  const key = mode === 'dark' ? DARK_STORAGE_KEY : LIGHT_STORAGE_KEY
  try {
    window.localStorage.setItem(key, normalized)
  } catch {
    // Storage may be unavailable; the in-memory choice still applies.
  }
  const unchanged = state[mode] === normalized && state.preview === null
  if (unchanged) return
  state = {
    ...state,
    [mode]: normalized,
    preview: null,
  }
  emit()
}

export function setThemePreview(mode: ThemeMode, id: string): void {
  const normalized = normalizeThemeId(id, mode)
  if (state.preview !== null && state.preview.mode === mode && state.preview.id === normalized) return
  state = {
    ...state,
    preview: { mode, id: normalized },
  }
  emit()
}

export function clearThemePreview(): void {
  if (state.preview === null) return
  state = {
    ...state,
    preview: null,
  }
  emit()
}

export function resolveEffectiveThemeId(current: ThemeState, hostDark: boolean): string {
  if (current.preview !== null) return current.preview.id
  return hostDark ? current.dark : current.light
}

export function useThemeState(): ThemeState {
  return React.useSyncExternalStore(subscribeTheme, getThemeState, getThemeState)
}

export function useEffectiveThemeId(hostDark: boolean): string {
  const current = useThemeState()
  return resolveEffectiveThemeId(current, hostDark)
}
