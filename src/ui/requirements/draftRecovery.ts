/**
 * Recovery copy of unsaved draft edits (not autosave). The explicit “Save draft”
 * stays the only way to change stored data (spec 0.9). Edits are copied to local
 * storage in this environment's namespace and offered back when the same draft is
 * reopened unchanged. Saving, discarding or a newer stored draft removes the copy.
 */
import { useEffect, useState } from 'react'
import { storageKey } from '../../core/environment'

export interface Recovery<T> {
  versionId: string
  /** Stored draft's lastChange when the edits started; a different value means the copy is outdated. */
  base: string
  savedAt: string
  state: T
}

const key = (versionId: string) => storageKey(`draftRecovery.${versionId}`)

export function readRecovery<T>(versionId: string, base: string, store: Storage | undefined = globalThis.localStorage): Recovery<T> | undefined {
  try {
    const raw = store?.getItem(key(versionId))
    if (!raw) return undefined
    const r = JSON.parse(raw) as Recovery<T>
    if (r.versionId !== versionId || r.base !== base) {
      store?.removeItem(key(versionId))
      return undefined
    }
    return r
  } catch {
    return undefined
  }
}

export function writeRecovery<T>(r: Recovery<T>, store: Storage | undefined = globalThis.localStorage): boolean {
  try {
    store?.setItem(key(r.versionId), JSON.stringify(r))
    return true
  } catch {
    return false // quota or private mode: the beforeunload warning still applies
  }
}

export function clearRecovery(versionId: string, store: Storage | undefined = globalThis.localStorage) {
  try {
    store?.removeItem(key(versionId))
  } catch {
    /* ignore */
  }
}

/** Debounced copy of `state` while `dirty`; cleared when clean. */
export function useRecoveryCopy<T>(versionId: string, base: string, state: T, dirty: boolean, delayMs = 500) {
  const [failed, setFailed] = useState(false)
  const json = JSON.stringify(state)
  useEffect(() => {
    if (!dirty) return
    const timer = setTimeout(() => setFailed(!writeRecovery({ versionId, base, savedAt: new Date().toISOString(), state: JSON.parse(json) as T })), delayMs)
    return () => clearTimeout(timer)
  }, [versionId, base, json, dirty, delayMs])
  return failed
}
