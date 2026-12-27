import type { LibraryData } from '../core/models'

/**
 * Shared storage interface. Only the IndexedDB adapter is implemented in the MVP.
 * IndexedDB is the working store, never a backup.
 */
export interface StorageStatus {
  /** Last successful local save, UTC ISO string */
  lastSavedAt?: string
  /** Last successful complete-backup file export, UTC ISO string */
  lastExportedAt?: string
  /** True when data changed after the last export */
  changedSinceExport: boolean
}

export interface Repository {
  /** Load the whole library, or undefined if the store is empty. */
  load(): Promise<LibraryData | undefined>
  /** Replace the whole library atomically (single transaction). On failure nothing changes. */
  replaceAll(data: LibraryData): Promise<void>
  /** Apply a set of upserts/deletes atomically (single transaction). */
  applyChanges(changes: ChangeSet): Promise<void>
  getStatus(): Promise<StorageStatus>
  markExported(at: string): Promise<void>
  /** Remove everything. Used by tests and explicit user reset only. */
  clear(): Promise<void>
}

type Collections = Omit<LibraryData, 'library'>
export type CollectionName = keyof Collections

export interface ChangeSet {
  library?: LibraryData['library']
  upsert?: { [K in CollectionName]?: Collections[K] }
  delete?: { [K in CollectionName]?: string[] }
}
