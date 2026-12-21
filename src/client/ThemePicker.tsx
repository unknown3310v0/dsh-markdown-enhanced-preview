/**
 * Palette button + floating theme picker popover for the preview toolbar.
 *
 * Reuses DSH's own `MenuSurface` and `SegmentedControl` primitives when
 * available so the popover matches native menus (surface fill, backdrop blur,
 * elevation stroke, radius, and tab indicator). Hovering or focusing a theme
 * temporarily previews its CSS inside the document preview; clicking persists
 * the selection for that mode.
 */
import * as React from 'react'
import { createPortal } from 'react-dom'
import { getPrimitives } from './primitives'
import { useHostTheme } from './theme'
import {
  clearThemePreview,
  setThemeForMode,
  setThemePreview,
  useThemeState,
} from './themePreferences'
import {
  DEFAULT_THEME_ID,
  getThemesByMode,
  type PreviewTheme,
  type ThemeMode,
} from './themes'
import type { Translator } from './types'

function PaletteIcon(): React.ReactElement {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="13.5" cy="6.5" r="0.8" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r="0.8" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r="0.8" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r="0.8" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </svg>
  )
}

function CheckIcon(): React.ReactElement {
  return (
    <svg
      className="mep-theme-check"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.25 8.5 6.5 11.75 12.75 4.5" />
    </svg>
  )
}

function ThemeSwatch({ theme }: { theme: PreviewTheme | null }): React.ReactElement {
  if (theme === null) {
    return (
      <span className="mep-theme-swatch mep-theme-swatch-default" aria-hidden="true" />
    )
  }
  const { bg, h1, link } = theme.palette
  return (
    <span className="mep-theme-swatch" style={{ backgroundColor: bg }} aria-hidden="true">
      <span className="mep-theme-swatch-dot" style={{ backgroundColor: h1 }} />
      <span className="mep-theme-swatch-dot" style={{ backgroundColor: link }} />
    </span>
  )
}

type SurfaceComponent = React.ForwardRefExoticComponent<
  React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>
>

type SegmentedComponent = React.ComponentType<{
  id: string
  value: string
  options: ReadonlyArray<{ value: string; label: string }>
  onChange: (value: string) => void
  label: string
  className?: string
}>

export function ThemePicker({ t }: { t: Translator }): React.ReactElement {
  const hostDark = useHostTheme()
  const themeState = useThemeState()
  const [open, setOpen] = React.useState(false)
  const [activeTab, setActiveTab] = React.useState<ThemeMode>(hostDark ? 'dark' : 'light')
  const [coords, setCoords] = React.useState<{ top: number; right: number }>({ top: 0, right: 0 })
  const segmentedId = React.useId()

  const buttonRef = React.useRef<HTMLButtonElement | null>(null)
  const popoverRef = React.useRef<HTMLDivElement | null>(null)

  const primitives = getPrimitives()
  const MenuSurface = primitives?.MenuSurface as SurfaceComponent | undefined
  const SegmentedControl = primitives?.SegmentedControl as SegmentedComponent | undefined

  const updatePosition = React.useCallback((): void => {
    const btn = buttonRef.current
    if (btn === null) return
    const rect = btn.getBoundingClientRect()
    const right = Math.max(8, window.innerWidth - rect.right)
    const top = Math.min(window.innerHeight - 120, rect.bottom + 6)
    setCoords({ top: Math.max(8, top), right })
  }, [])

  const close = React.useCallback((): void => {
    setOpen(false)
    clearThemePreview()
  }, [])

  const toggle = React.useCallback((): void => {
    if (open) {
      close()
      return
    }
    setActiveTab(hostDark ? 'dark' : 'light')
    updatePosition()
    setOpen(true)
  }, [close, hostDark, open, updatePosition])

  React.useEffect(() => {
    if (!open) return
    updatePosition()
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null
      if (target === null) return
      if (buttonRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      close()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close()
        buttonRef.current?.focus()
      }
    }
    const onReposition = (): void => updatePosition()

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onReposition)
    window.addEventListener('scroll', onReposition, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onReposition)
      window.removeEventListener('scroll', onReposition, true)
    }
  }, [open, close, updatePosition])

  React.useEffect(() => () => {
    clearThemePreview()
  }, [])

  React.useEffect(() => {
    if (!open) return
    const target = popoverRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?? popoverRef.current?.querySelector<HTMLElement>('[role="option"]')
    target?.focus()
  }, [open])

  const savedId = activeTab === 'dark' ? themeState.dark : themeState.light
  const items = React.useMemo(() => getThemesByMode(activeTab), [activeTab])
  const hasCustomTheme = themeState.light !== DEFAULT_THEME_ID || themeState.dark !== DEFAULT_THEME_ID

  const tabOptions = React.useMemo(() => [
    { value: 'light', label: t('theme.light') },
    { value: 'dark', label: t('theme.dark') },
  ], [t])

  const handleTabChange = (next: string): void => {
    const mode: ThemeMode = next === 'dark' ? 'dark' : 'light'
    clearThemePreview()
    setActiveTab(mode)
  }

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const modes: readonly ThemeMode[] = ['light', 'dark']
    const current = modes.indexOf(activeTab)
    let nextIndex = 0
    if (event.key === 'End') nextIndex = modes.length - 1
    else if (event.key === 'ArrowLeft') nextIndex = (current - 1 + modes.length) % modes.length
    else if (event.key === 'ArrowRight') nextIndex = (current + 1) % modes.length
    const nextMode = modes[nextIndex]
    if (nextMode === undefined) return
    handleTabChange(nextMode)
    document.getElementById(`${segmentedId}-${nextMode}`)?.focus()
  }

  const selectTheme = React.useCallback((id: string): void => {
    setThemeForMode(activeTab, id)
    setOpen(false)
    buttonRef.current?.focus()
  }, [activeTab])

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
    if (options.length === 0) return
    const current = options.findIndex(option => option === document.activeElement)
    let nextIndex = 0
    if (event.key === 'End') nextIndex = options.length - 1
    else if (event.key === 'ArrowDown') nextIndex = current < 0 ? 0 : (current + 1) % options.length
    else if (event.key === 'ArrowUp') nextIndex = current < 0 ? options.length - 1 : (current - 1 + options.length) % options.length
    event.preventDefault()
    options[nextIndex]?.focus()
  }

  const popoverBody = (
    <>
      <div className="mep-theme-header">
        {SegmentedControl !== undefined
          ? (
            <SegmentedControl
              id={segmentedId}
              value={activeTab}
              options={tabOptions}
              onChange={handleTabChange}
              label={t('theme.modeLabel')}
              className="mep-theme-segmented"
            />
          )
          : (
            <div className="mep-theme-tabs" role="tablist" aria-label={t('theme.modeLabel')}>
              {tabOptions.map(option => (
                <button
                  key={option.value}
                  id={`${segmentedId}-${option.value}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === option.value}
                  aria-controls={`${segmentedId}-${option.value}-panel`}
                  tabIndex={activeTab === option.value ? 0 : -1}
                  className={`mep-theme-tab${activeTab === option.value ? ' is-active' : ''}`}
                  onClick={() => handleTabChange(option.value)}
                  onKeyDown={handleTabKeyDown}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
      </div>

      <div
        className="mep-theme-panel"
        role="tabpanel"
        id={`${segmentedId}-${activeTab}-panel`}
        aria-labelledby={`${segmentedId}-${activeTab}`}
      >
        <div
          className="mep-theme-list"
          role="listbox"
          aria-label={t(activeTab === 'light' ? 'theme.light' : 'theme.dark')}
          onKeyDown={handleListKeyDown}
        >
          <button
            type="button"
            role="option"
            aria-selected={savedId === DEFAULT_THEME_ID}
            className="mep-theme-item"
            onMouseEnter={() => setThemePreview(activeTab, DEFAULT_THEME_ID)}
            onFocus={() => setThemePreview(activeTab, DEFAULT_THEME_ID)}
            onClick={() => selectTheme(DEFAULT_THEME_ID)}
          >
            <ThemeSwatch theme={null} />
            <span className="mep-theme-name">{t('theme.default')}</span>
            {savedId === DEFAULT_THEME_ID ? <CheckIcon /> : null}
          </button>

          <div className="mep-theme-separator" role="separator" />

          {items.map((theme) => {
            const selected = savedId === theme.id
            return (
              <button
                key={theme.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-mep-theme-option={theme.id}
                className="mep-theme-item"
                onMouseEnter={() => setThemePreview(activeTab, theme.id)}
                onFocus={() => setThemePreview(activeTab, theme.id)}
                onClick={() => selectTheme(theme.id)}
              >
                <ThemeSwatch theme={theme} />
                <span className="mep-theme-name">{theme.name}</span>
                {selected ? <CheckIcon /> : null}
              </button>
            )
          })}
        </div>

        <div className="mep-theme-hint">{t('theme.hint')}</div>
      </div>
    </>
  )

  const popoverStyle: React.CSSProperties = {
    top: `${coords.top}px`,
    right: `${coords.right}px`,
  }

  const popover = open && typeof document !== 'undefined'
    ? createPortal(
        MenuSurface !== undefined
          ? (
            <MenuSurface
              ref={popoverRef}
              className="mep-theme-popover mep-theme-popover-native"
              role="dialog"
              aria-label={t('theme.panelTitle')}
              style={popoverStyle}
              onMouseLeave={clearThemePreview}
            >
              {popoverBody}
            </MenuSurface>
          )
          : (
            <div
              ref={popoverRef}
              className="mep-theme-popover"
              role="dialog"
              aria-label={t('theme.panelTitle')}
              style={popoverStyle}
              onMouseLeave={clearThemePreview}
            >
              {popoverBody}
            </div>
          ),
        document.body,
      )
    : null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`mep-tool mep-tool-icon${open || hasCustomTheme ? ' is-active' : ''}`}
        data-mep-theme-toggle
        aria-label={t('theme.buttonAria')}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t('theme.buttonTitle')}
        onClick={toggle}
      >
        <PaletteIcon />
      </button>
      {popover}
    </>
  )
}
