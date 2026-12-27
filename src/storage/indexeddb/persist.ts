export type PersistResult = 'granted' | 'denied' | 'unsupported'

/**
 * Ask the browser to keep IndexedDB data under storage pressure (navigator.storage.persist()).
 * This only lowers the risk of eviction; it is NOT a backup. Users must still export backup files.
 */
export async function requestPersistentStorage(): Promise<PersistResult> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
  if (!storage || typeof storage.persist !== 'function') return 'unsupported'
  try {
    return (await storage.persist()) ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/** Whether storage is already persistent. Returns undefined when the API is unavailable. */
export async function isStoragePersisted(): Promise<boolean | undefined> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
  if (!storage || typeof storage.persisted !== 'function') return undefined
  try {
    return await storage.persisted()
  } catch {
    return undefined
  }
}
