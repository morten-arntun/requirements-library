import { useCallback, useSyncExternalStore } from 'react'

/**
 * Colour theme: follow the operating system (default), or always light or dark. One setting per
 * browser, shared by production, «Demomodus» and previews (`reqlib.theme`), never in the JSON.
 * `public/theme.js` applies it before the app loads; this module keeps it up to date.
 */
export type ThemePreference = 'system' | 'light' | 'dark'
export const THEME_KEY = 'reqlib.theme'
const listeners = new Set<() => void>()
const media = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)')

export function getThemePreference(): ThemePreference {
  try {
    const v = globalThis.localStorage?.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function resolveTheme(pref: ThemePreference, systemDark = Boolean(media()?.matches)): 'light' | 'dark' {
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref
}

export function applyTheme(pref: ThemePreference = getThemePreference()) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = resolveTheme(pref)
}

export function setThemePreference(pref: ThemePreference) {
  if (pref === 'system') globalThis.localStorage?.removeItem(THEME_KEY)
  else globalThis.localStorage?.setItem(THEME_KEY, pref)
  applyTheme(pref)
  for (const l of listeners) l()
}

/** Follow OS changes while the preference is «Følg systemet». Call once at startup. */
export function watchSystemTheme() {
  applyTheme()
  media()?.addEventListener?.('change', () => {
    if (getThemePreference() === 'system') applyTheme('system')
  })
}

export function useThemePreference(): [ThemePreference, (p: ThemePreference) => void] {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => globalThis.localStorage?.getItem(THEME_KEY) ?? '',
    () => '',
  )
  return [getThemePreference(), useCallback(setThemePreference, [])]
}
