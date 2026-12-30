import { storageKey } from '../../core/environment'
import { useCallback, useSyncExternalStore } from 'react'
import type { Author } from '../../core/models'

/**
 * The current user's author identity (name + title/role), stored locally in the
 * browser only. Used for new versions, lifecycle events and package publications.
 * There is no login, so this is informational, not a verified identity.
 */
const KEY = storageKey('author')
const listeners = new Set<() => void>()

export function getAuthor(): Author | undefined {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return undefined
    const a = JSON.parse(raw) as { name?: string; title?: string }
    const out: { name?: string; title?: string } = {}
    if (a.name?.trim()) out.name = a.name.trim()
    if (a.title?.trim()) out.title = a.title.trim()
    return out.name || out.title ? (out as Author) : undefined
  } catch {
    return undefined
  }
}

export function setAuthor(a: { name?: string; title?: string }) {
  globalThis.localStorage?.setItem(KEY, JSON.stringify(a))
  for (const l of listeners) l()
}

/** React hook: [author | undefined, setAuthor]. Undefined means the user must set it in Settings first. */
export function useAuthor(): [Author | undefined, (a: { name?: string; title?: string }) => void] {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => globalThis.localStorage?.getItem(KEY) ?? '',
    () => '',
  )
  void raw
  return [getAuthor(), useCallback(setAuthor, [])]
}
