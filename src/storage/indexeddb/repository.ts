import { LIBRARY_COLLECTIONS, type LibraryData } from '../../core/models'
import { nowUtc } from '../../core/time'
import type { ChangeSet, CollectionName, Repository, StorageStatus } from '../repository'
import { DATA_TABLES, DEFAULT_DB_NAME, type MetaRow, openReqLibDb, type ReqLibDb } from './db'
import { type ImmutableCollection, ImmutableRecordError } from './errors'

export interface IndexedDbRepositoryOptions {
  /** Clock used for lastSavedAt. Defaults to nowUtc(). */
  now?: () => string
}

const COLLECTIONS: readonly CollectionName[] = LIBRARY_COLLECTIONS

const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Structural equality for plain JSON values, independent of property order. */
function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const bb = b as unknown[]
    return a.length === bb.length && a.every((v, i) => jsonEqual(v, bb[i]))
  }
  const ao = a as Record<string, unknown>
  const bo = b as Record<string, unknown>
  const ak = Object.keys(ao).filter((k) => ao[k] !== undefined)
  const bk = Object.keys(bo).filter((k) => bo[k] !== undefined)
  return ak.length === bk.length && ak.every((k) => Object.hasOwn(bo, k) && jsonEqual(ao[k], bo[k]))
}

function hasChanges(changes: ChangeSet): boolean {
  if (changes.library) return true
  return COLLECTIONS.some((c) => (changes.upsert?.[c]?.length ?? 0) > 0 || (changes.delete?.[c]?.length ?? 0) > 0)
}

export class IndexedDbRepository implements Repository {
  readonly db: ReqLibDb
  private readonly now: () => string

  constructor(db: ReqLibDb, options: IndexedDbRepositoryOptions = {}) {
    this.db = db
    this.now = options.now ?? (() => nowUtc())
  }

  /** Untyped access to a collection table (all tables have primary key `id`). */
  private table(c: CollectionName) {
    return this.db[c] as unknown as {
      bulkAdd(rows: readonly object[]): Promise<unknown>
      bulkPut(rows: readonly object[]): Promise<unknown>
      bulkDelete(ids: string[]): Promise<void>
      bulkGet(ids: string[]): Promise<({ status?: string } | undefined)[]>
    }
  }

  private get allTables() {
    return [...DATA_TABLES.map((t) => this.db[t]), this.db.meta]
  }

  async load(): Promise<LibraryData | undefined> {
    const db = this.db
    return db.transaction('r', this.allTables, async () => {
      const libraries = await db.library.toArray()
      if (libraries.length === 0) return undefined
      // Primary-key order (by id) is guaranteed by IndexedDB; sort again to be explicit.
      const lists = await Promise.all(COLLECTIONS.map((c) => (db[c] as unknown as { toArray(): Promise<{ id: string }[]> }).toArray()))
      const data = { library: libraries[0] } as Record<string, unknown>
      COLLECTIONS.forEach((c, i) => (data[c] = lists[i].sort(byId)))
      return data as unknown as LibraryData
    })
  }

  async replaceAll(data: LibraryData): Promise<void> {
    const db = this.db
    await db.transaction('rw', this.allTables, async () => {
      await Promise.all(DATA_TABLES.map((t) => db[t].clear()))
      await db.library.add(data.library)
      for (const c of COLLECTIONS) await this.table(c).bulkAdd(data[c] ?? [])
      await this.touchSaved()
    })
  }

  async applyChanges(changes: ChangeSet): Promise<void> {
    if (!hasChanges(changes)) return
    const db = this.db
    await db.transaction('rw', this.allTables, async () => {
      await this.guardImmutable(changes)
      // Deletes are applied before upserts.
      for (const c of COLLECTIONS) {
        const ids = changes.delete?.[c]
        if (ids?.length) await this.table(c).bulkDelete(ids)
      }
      if (changes.library) {
        // One library per store: replace any existing root object.
        await db.library.clear()
        await db.library.put(changes.library)
      }
      for (const c of COLLECTIONS) {
        const rows = changes.upsert?.[c]
        if (rows?.length) await this.table(c).bulkPut(rows)
      }
      await this.touchSaved()
    })
  }

  /**
   * Published requirement versions, package versions and project baselines may not be changed or deleted.
   * Re-writing an identical record is allowed (no-op). Runs inside the write transaction.
   */
  private async guardImmutable(changes: ChangeSet): Promise<void> {
    const check = async (
      collection: ImmutableCollection,
      frozen: string,
      upserts: { id: string }[] = [],
      deletes: string[] = [],
    ) => {
      const table = this.table(collection)
      const delStored = await table.bulkGet(deletes)
      deletes.forEach((id, i) => {
        if (delStored[i]?.status === frozen) throw new ImmutableRecordError(collection, id, 'delete')
      })
      const upStored = await table.bulkGet(upserts.map((r) => r.id))
      upserts.forEach((rec, i) => {
        const stored = upStored[i]
        if (stored?.status === frozen && !jsonEqual(stored, rec)) {
          throw new ImmutableRecordError(collection, rec.id, 'update')
        }
      })
    }
    await check('requirementVersions', 'published', changes.upsert?.requirementVersions, changes.delete?.requirementVersions)
    await check('packageVersions', 'published', changes.upsert?.packageVersions, changes.delete?.packageVersions)
    await check('projectBaselines', 'published', changes.upsert?.projectBaselines, changes.delete?.projectBaselines)
  }

  private async readMeta(): Promise<MetaRow> {
    return (await this.db.meta.get('status')) ?? { key: 'status', changedSinceExport: false }
  }

  private async touchSaved(): Promise<void> {
    const meta = await this.readMeta()
    await this.db.meta.put({ ...meta, lastSavedAt: this.now(), changedSinceExport: true })
  }

  async getStatus(): Promise<StorageStatus> {
    const { key: _key, ...status } = await this.readMeta()
    return status
  }

  async markExported(at: string): Promise<void> {
    await this.db.transaction('rw', this.db.meta, async () => {
      const meta = await this.readMeta()
      await this.db.meta.put({ ...meta, lastExportedAt: at, changedSinceExport: false })
    })
  }

  async clear(): Promise<void> {
    const db = this.db
    await db.transaction('rw', this.allTables, async () => {
      await Promise.all(this.allTables.map((t) => t.clear()))
    })
  }

  /** Close the underlying database connection. */
  close(): void {
    this.db.close()
  }
}

export function createIndexedDbRepository(
  dbName: string = DEFAULT_DB_NAME,
  options: IndexedDbRepositoryOptions = {},
): IndexedDbRepository {
  return new IndexedDbRepository(openReqLibDb(dbName), options)
}
