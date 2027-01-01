import { LIBRARY_COLLECTIONS, type LibraryData } from './models'

type Collections = Omit<LibraryData, 'library'>
export type CollectionName = keyof Collections

/** A set of upserts and deletes applied atomically. Produced by commands, applied by storage. */
export interface ChangeSet {
  library?: LibraryData['library']
  upsert?: { [K in CollectionName]?: Collections[K] }
  delete?: { [K in CollectionName]?: string[] }
}

const COLLECTIONS: readonly CollectionName[] = LIBRARY_COLLECTIONS

/** Pure: apply a ChangeSet to LibraryData in memory (deletes first, then upserts), same order as storage. */
export function applyChangeSet(data: LibraryData, changes: ChangeSet): LibraryData {
  const next = { ...data, library: changes.library ?? data.library } as LibraryData
  for (const c of COLLECTIONS) {
    const del = new Set(changes.delete?.[c] ?? [])
    const ups = (changes.upsert?.[c] ?? []) as { id: string }[]
    const upIds = new Set(ups.map((u) => u.id))
    const kept = ((data[c] ?? []) as { id: string }[]).filter((o) => !del.has(o.id) && !upIds.has(o.id))
    ;(next as unknown as Record<string, unknown>)[c] = [...kept, ...ups].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }
  return next
}

export function isEmptyChangeSet(c: ChangeSet): boolean {
  if (c.library) return false
  return !COLLECTIONS.some((k) => (c.upsert?.[k]?.length ?? 0) > 0 || (c.delete?.[k]?.length ?? 0) > 0)
}
