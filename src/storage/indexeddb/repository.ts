import type { LibraryData } from '../../core/models'
import { nowUtc } from '../../core/time'
import type { ChangeSet, CollectionName, Repository, StorageStatus } from '../repository'
import { DATA_TABLES, DEFAULT_DB_NAME, type MetaRow, openReqLibDb, type ReqLibDb } from './db'
import { ImmutableRecordError } from './errors'

export interface IndexedDbRepositoryOptions {
  /** Clock used for lastSavedAt. Defaults to nowUtc(). */
  now?: () => string
}

const COLLECTIONS: CollectionName[] = [
  'categories',
  'requirements',
  'requirementVersions',
  'packages',
  'packageVersions',
  'relations',
]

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

  private get allTables() {
    return [...DATA_TABLES.map((t) => this.db[t]), this.db.meta]
  }

  async load(): Promise<LibraryData | undefined> {
    const db = this.db
    return db.transaction('r', this.allTables, async () => {
      const libraries = await db.library.toArray()
      if (libraries.length === 0) return undefined
      // Primary-key order (by id) is guaranteed by IndexedDB; sort again to be explicit.
      const [categories, requirements, requirementVersions, packages, packageVersions, relations] = await Promise.all([
        db.categories.toArray(),
        db.requirements.toArray(),
        db.requirementVersions.toArray(),
        db.packages.toArray(),
        db.packageVersions.toArray(),
        db.relations.toArray(),
      ])
      return {
        library: libraries[0],
        categories: categories.sort(byId),
        requirements: requirements.sort(byId),
        requirementVersions: requirementVersions.sort(byId),
        packages: packages.sort(byId),
        packageVersions: packageVersions.sort(byId),
        relations: relations.sort(byId),
      }
    })
  }

  async replaceAll(data: LibraryData): Promise<void> {
    const db = this.db
    await db.transaction('rw', this.allTables, async () => {
      await Promise.all(DATA_TABLES.map((t) => db[t].clear()))
      await db.library.add(data.library)
      await db.categories.bulkAdd(data.categories)
      await db.requirements.bulkAdd(data.requirements)
      await db.requirementVersions.bulkAdd(data.requirementVersions)
      await db.packages.bulkAdd(data.packages)
      await db.packageVersions.bulkAdd(data.packageVersions)
      await db.relations.bulkAdd(data.relations)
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
        if (ids?.length) await db[c].bulkDelete(ids)
      }
      if (changes.library) {
        // One library per store: replace any existing root object.
        await db.library.clear()
        await db.library.put(changes.library)
      }
      const up = changes.upsert ?? {}
      if (up.categories?.length) await db.categories.bulkPut(up.categories)
      if (up.requirements?.length) await db.requirements.bulkPut(up.requirements)
      if (up.requirementVersions?.length) await db.requirementVersions.bulkPut(up.requirementVersions)
      if (up.packages?.length) await db.packages.bulkPut(up.packages)
      if (up.packageVersions?.length) await db.packageVersions.bulkPut(up.packageVersions)
      if (up.relations?.length) await db.relations.bulkPut(up.relations)
      await this.touchSaved()
    })
  }

  /**
   * Published requirement versions and locked package versions may not be changed or deleted.
   * Re-writing an identical record is allowed (no-op). Runs inside the write transaction.
   */
  private async guardImmutable(changes: ChangeSet): Promise<void> {
    const db = this.db
    const check = async (
      collection: 'requirementVersions' | 'packageVersions',
      frozen: string,
      upserts: { id: string }[] = [],
      deletes: string[] = [],
    ) => {
      const table = db[collection]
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
    await check('packageVersions', 'locked', changes.upsert?.packageVersions, changes.delete?.packageVersions)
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
