import { storageKey } from '../../core/environment'
import { useCallback, useSyncExternalStore } from 'react'

/**
 * What to show of each requirement in lists, packages, «Gjennomgang» and projects:
 * text, tables and figures. One setting for the whole app, stored in this browser only.
 * The requirement page and printed documents always show everything.
 */
export interface Display {
  text: boolean
  tables: boolean
  figures: boolean
}
export const SHOW_ALL: Display = { text: true, tables: true, figures: true }
const KEY = storageKey('display')
const listeners = new Set<() => void>()

export function getDisplay(): Display {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return SHOW_ALL
    const v = JSON.parse(raw) as Partial<Record<keyof Display, unknown>>
    return { text: v.text !== false, tables: v.tables !== false, figures: v.figures !== false }
  } catch {
    return SHOW_ALL
  }
}

export function setDisplay(d: Display) {
  globalThis.localStorage?.setItem(KEY, JSON.stringify(d))
  for (const l of listeners) l()
}

export const allShown = (d: Display) => d.text && d.tables && d.figures

/** React hook: [display, setDisplay]. All components using it update together. */
export function useDisplay(): [Display, (d: Display) => void] {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => globalThis.localStorage?.getItem(KEY) ?? '',
    () => '',
  )
  void raw
  return [getDisplay(), useCallback(setDisplay, [])]
}
