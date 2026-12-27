import type { LibraryData } from '../core/models'
import { nowUtc } from '../core/time'
import type { ChangeSet, CollectionName, Repository, StorageStatus } from './repository'

/**
 * In-memory Repository used until the IndexedDB adapter is wired in, and in tests.
 * Data is lost on reload. Same semantics as the real adapter: whole-library replace,
 * atomic change sets and export tracking.
 */
export class MemoryRepository implements Repository {
  private data: LibraryData | undefined
  private status: StorageStatus = { changedSinceExport: false }
  private readonly now: () => string

  constructor(options: { initialData?: LibraryData; initialStatus?: StorageStatus; now?: () => string } = {}) {
    this.data = options.initialData ? structuredClone(options.initialData) : undefined
    if (options.initialStatus) this.status = { ...options.initialStatus }
    this.now = options.now ?? (() => nowUtc())
  }

  async load(): Promise<LibraryData | undefined> {
    return this.data ? structuredClone(this.data) : undefined
  }

  async replaceAll(data: LibraryData): Promise<void> {
    this.data = structuredClone(data)
    this.touch()
  }

  async applyChanges(changes: ChangeSet): Promise<void> {
    const base = this.data
    if (!base && !changes.library) throw new Error('Cannot apply changes to an empty library without a library object')
    // Work on a copy so a failure leaves the stored data unchanged.
    const next: LibraryData = base
      ? structuredClone(base)
      : {
          library: changes.library!,
          categories: [],
          requirements: [],
          requirementVersions: [],
          packages: [],
          packageVersions: [],
          relations: [],
        }
    if (changes.library) next.library = structuredClone(changes.library)
    for (const name of Object.keys(changes.upsert ?? {}) as CollectionName[]) {
      const items = (changes.upsert?.[name] ?? []) as { id: string }[]
      const list = next[name] as { id: string }[]
      for (const item of items) {
        const i = list.findIndex((x) => x.id === item.id)
        if (i >= 0) list[i] = structuredClone(item)
        else list.push(structuredClone(item))
      }
    }
    for (const name of Object.keys(changes.delete ?? {}) as CollectionName[]) {
      const ids = new Set(changes.delete?.[name] ?? [])
      ;(next as unknown as Record<CollectionName, { id: string }[]>)[name] = (next[name] as { id: string }[]).filter(
        (x) => !ids.has(x.id),
      )
    }
    this.data = next
    this.touch()
  }

  async getStatus(): Promise<StorageStatus> {
    return { ...this.status }
  }

  async markExported(at: string): Promise<void> {
    this.status = { ...this.status, lastExportedAt: at, changedSinceExport: false }
  }

  async clear(): Promise<void> {
    this.data = undefined
    this.status = { changedSinceExport: false }
  }

  private touch() {
    this.status = { ...this.status, lastSavedAt: this.now(), changedSinceExport: true }
  }
}
