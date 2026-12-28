import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LibraryData, LibraryDocument, PackageVersion, RequirementVersion } from '../../src/core/models'
import {
  createIndexedDbRepository,
  ImmutableRecordError,
  type IndexedDbRepository,
  requestPersistentStorage,
} from '../../src/storage/indexeddb'

const fixture = (name: string): LibraryDocument =>
  JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'valid', name), 'utf8'))

function toData(doc: LibraryDocument): LibraryData {
  const { schemaVersion: _s, header: _h, ...data } = doc
  return data
}

const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
function sorted(d: LibraryData): LibraryData {
  return {
    library: d.library,
    categories: byId(d.categories),
    requirements: byId(d.requirements),
    requirementVersions: byId(d.requirementVersions),
    packages: byId(d.packages),
    packageVersions: byId(d.packageVersions),
    relations: byId(d.relations),
    projects: byId(d.projects),
    projectBaselines: byId(d.projectBaselines),
  }
}

let n = 0
let repo: IndexedDbRepository
let tick = 0
const clock = () => `2026-12-27T20:00:${String(tick++).padStart(2, '0')}Z`

beforeEach(() => {
  tick = 0
  repo = createIndexedDbRepository(`reqlib-test-${++n}-${Date.now()}`, { now: clock })
})
afterEach(async () => {
  await repo.db.delete()
})

const full = () => toData(fixture('backup-full.json'))
const published = (d: LibraryData) => d.requirementVersions.find((v) => v.status === 'published')!
const draft = (d: LibraryData) => d.requirementVersions.find((v) => v.status === 'draft')!
const locked = (d: LibraryData) => d.packageVersions.find((v) => v.status === 'published')!

describe('IndexedDB repository: load / replaceAll', () => {
  it('returns undefined for an empty store', async () => {
    expect(await repo.load()).toBeUndefined()
  })

  it('round-trips backup-full.json (ignoring header and schemaVersion)', async () => {
    const data = full()
    await repo.replaceAll(data)
    const loaded = await repo.load()
    expect(loaded).toEqual(sorted(data))
  })

  it('round-trips backup-minimal.json', async () => {
    const data = toData(fixture('backup-minimal.json'))
    await repo.replaceAll(data)
    expect(await repo.load()).toEqual(sorted(data))
  })

  it('returns arrays sorted by id', async () => {
    const data = full()
    data.requirementVersions.reverse()
    data.categories.reverse()
    await repo.replaceAll(data)
    const loaded = (await repo.load())!
    for (const k of ['categories', 'requirements', 'requirementVersions', 'packages', 'packageVersions', 'relations'] as const) {
      const ids = loaded[k].map((x) => x.id)
      expect(ids).toEqual([...ids].sort())
    }
  })

  it('replaceAll removes records not present in the new data', async () => {
    await repo.replaceAll(full())
    const minimal = toData(fixture('backup-minimal.json'))
    await repo.replaceAll(minimal)
    expect(await repo.load()).toEqual(sorted(minimal))
  })

  it('replaceAll may overwrite published requirement and package versions (restore is exempt from the guard)', async () => {
    const data = full()
    await repo.replaceAll(data)
    const changed = structuredClone(data)
    published(changed).title = 'Restored title'
    locked(changed).revisionComment = 'Restored comment'
    await repo.replaceAll(changed)
    expect(await repo.load()).toEqual(sorted(changed))
  })
})

describe('IndexedDB repository: atomicity', () => {
  it('replaceAll leaves the store unchanged when a record is invalid', async () => {
    const data = full()
    await repo.replaceAll(data)
    const bad = structuredClone(data)
    bad.requirements[0].primarySubjectAreaId = 'changed-before-failure'
    // Missing primary key makes the write fail after earlier tables were cleared and written.
    delete (bad.relations[0] as { id?: string }).id
    await expect(repo.replaceAll(bad)).rejects.toThrow()
    expect(await repo.load()).toEqual(sorted(data))
  })

  it('replaceAll leaves the store unchanged on duplicate ids', async () => {
    const data = full()
    await repo.replaceAll(data)
    const bad = structuredClone(data)
    bad.packageVersions.push(structuredClone(bad.packageVersions[0]))
    await expect(repo.replaceAll(bad)).rejects.toThrow()
    expect(await repo.load()).toEqual(sorted(data))
  })

  it('applyChanges rolls back everything when a hook throws mid-transaction', async () => {
    const data = full()
    await repo.replaceAll(data)
    const before = await repo.getStatus()
    const unsubscribe = () => repo.db.relations.hook('creating').unsubscribe(fail)
    function fail(): void {
      throw new Error('simulated failure')
    }
    repo.db.relations.hook('creating', fail)
    const req = { ...data.requirements[0], lastChange: '2027-01-01T00:00:00Z' }
    const rel = { ...data.relations[0], id: '00000000-0000-4000-8000-0000000000ff' }
    try {
      await expect(
        repo.applyChanges({
          library: { ...data.library, name: 'Changed' },
          upsert: { requirements: [req], relations: [rel] },
          delete: { categories: [data.categories[0].id] },
        }),
      ).rejects.toThrow('simulated failure')
    } finally {
      unsubscribe()
    }
    expect(await repo.load()).toEqual(sorted(data))
    expect(await repo.getStatus()).toEqual(before)
  })

  it('applyChanges rolls back when a later upsert is invalid', async () => {
    const data = full()
    await repo.replaceAll(data)
    const goodCat = { ...data.categories[0], name: 'Renamed' }
    const badRel = { ...data.relations[0] } as { id?: string }
    delete badRel.id
    await expect(
      repo.applyChanges({ upsert: { categories: [goodCat], relations: [badRel as LibraryData['relations'][number]] } }),
    ).rejects.toThrow()
    expect(await repo.load()).toEqual(sorted(data))
  })
})

describe('IndexedDB repository: applyChanges', () => {
  it('upserts and deletes records', async () => {
    const data = full()
    await repo.replaceAll(data)
    const cat = { ...data.categories[0], name: 'Renamed' }
    await repo.applyChanges({
      library: { ...data.library, name: 'New name' },
      upsert: { categories: [cat] },
      delete: { relations: [data.relations[0].id] },
    })
    const loaded = (await repo.load())!
    expect(loaded.library.name).toBe('New name')
    expect(loaded.categories.find((c) => c.id === cat.id)!.name).toBe('Renamed')
    expect(loaded.relations).toEqual([])
  })

  it('allows editing and deleting drafts, and publishing a draft', async () => {
    const data = full()
    await repo.replaceAll(data)
    const d = draft(data)
    await repo.applyChanges({ upsert: { requirementVersions: [{ ...d, title: 'Edited draft' }] } })
    expect((await repo.load())!.requirementVersions.find((v) => v.id === d.id)!.title).toBe('Edited draft')
    const pub: RequirementVersion = {
      ...d,
      status: 'published',
      revisionComment: 'Publish',
      publishedAt: '2027-01-01T00:00:00Z',
      lastChange: '2027-01-01T00:00:00Z',
    }
    await repo.applyChanges({ upsert: { requirementVersions: [pub] } })
    expect((await repo.load())!.requirementVersions.find((v) => v.id === d.id)!.status).toBe('published')
  })

  it('allows deleting a draft version', async () => {
    const data = full()
    await repo.replaceAll(data)
    await repo.applyChanges({ delete: { requirementVersions: [draft(data).id] } })
    expect((await repo.load())!.requirementVersions.some((v) => v.id === draft(data).id)).toBe(false)
  })
})

describe('IndexedDB repository: immutability guard', () => {
  async function expectRejected(change: Parameters<IndexedDbRepository['applyChanges']>[0], data: LibraryData) {
    const before = await repo.getStatus()
    const err = await repo.applyChanges(change).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ImmutableRecordError)
    expect(await repo.load()).toEqual(sorted(data))
    expect(await repo.getStatus()).toEqual(before)
    return err as ImmutableRecordError
  }

  it('rejects modifying a published requirement version, writing nothing else', async () => {
    const data = full()
    await repo.replaceAll(data)
    const p = published(data)
    const err = await expectRejected(
      {
        upsert: { categories: [{ ...data.categories[0], name: 'Should not be saved' }], requirementVersions: [{ ...p, text: 'Changed' }] },
      },
      data,
    )
    expect(err.collection).toBe('requirementVersions')
    expect(err.id).toBe(p.id)
    expect(err.operation).toBe('update')
  })

  it('rejects unpublishing a published requirement version', async () => {
    const data = full()
    await repo.replaceAll(data)
    const { publishedAt: _p, ...rest } = published(data)
    await expectRejected({ upsert: { requirementVersions: [{ ...rest, status: 'draft' }] } }, data)
  })

  it('rejects deleting a published requirement version', async () => {
    const data = full()
    await repo.replaceAll(data)
    const err = await expectRejected({ delete: { requirementVersions: [published(data).id] } }, data)
    expect(err.operation).toBe('delete')
  })

  it('rejects modifying or deleting a published package version', async () => {
    const data = full()
    await repo.replaceAll(data)
    const l = locked(data)
    const changed: PackageVersion = { ...l, items: [] }
    const err = await expectRejected({ upsert: { packageVersions: [changed] } }, data)
    expect(err.collection).toBe('packageVersions')
    await expectRejected({ delete: { packageVersions: [l.id] } }, data)
  })

  it('allows re-writing an identical published version (property order ignored)', async () => {
    const data = full()
    await repo.replaceAll(data)
    const p = published(data)
    const reordered = Object.fromEntries(Object.entries(p).reverse()) as RequirementVersion
    await repo.applyChanges({ upsert: { requirementVersions: [reordered] } })
    expect(await repo.load()).toEqual(sorted(data))
  })

  it('allows adding a new published version', async () => {
    const data = full()
    await repo.replaceAll(data)
    const p = { ...published(data), id: '00000000-0000-4000-8000-0000000000aa', versionNumber: 99 }
    await repo.applyChanges({ upsert: { requirementVersions: [p] } })
    expect((await repo.load())!.requirementVersions.some((v) => v.id === p.id)).toBe(true)
  })
})

describe('IndexedDB repository: status tracking', () => {
  it('starts with no dates and no changes', async () => {
    expect(await repo.getStatus()).toEqual({ changedSinceExport: false })
  })

  it('tracks saves and exports', async () => {
    const data = full()
    await repo.replaceAll(data)
    expect(await repo.getStatus()).toEqual({ lastSavedAt: '2026-12-27T20:00:00Z', changedSinceExport: true })

    await repo.markExported('2026-12-27T21:00:00Z')
    expect(await repo.getStatus()).toEqual({
      lastSavedAt: '2026-12-27T20:00:00Z',
      lastExportedAt: '2026-12-27T21:00:00Z',
      changedSinceExport: false,
    })

    await repo.applyChanges({ upsert: { categories: [{ ...data.categories[0], name: 'X' }] } })
    expect(await repo.getStatus()).toEqual({
      lastSavedAt: '2026-12-27T20:00:01Z',
      lastExportedAt: '2026-12-27T21:00:00Z',
      changedSinceExport: true,
    })
  })

  it('does not touch status for an empty change set', async () => {
    await repo.replaceAll(full())
    await repo.markExported('2026-12-27T21:00:00Z')
    const before = await repo.getStatus()
    await repo.applyChanges({ upsert: { categories: [] }, delete: {} })
    expect(await repo.getStatus()).toEqual(before)
  })

  it('does not update status on a failed write', async () => {
    await repo.replaceAll(full())
    await repo.markExported('2026-12-27T21:00:00Z')
    const before = await repo.getStatus()
    await expect(repo.applyChanges({ delete: { requirementVersions: [published(full()).id] } })).rejects.toThrow()
    expect(await repo.getStatus()).toEqual(before)
  })

  it('persists data and status across connections', async () => {
    const data = full()
    await repo.replaceAll(data)
    const name = repo.db.name
    repo.close()
    repo = createIndexedDbRepository(name)
    expect(await repo.load()).toEqual(sorted(data))
    expect((await repo.getStatus()).changedSinceExport).toBe(true)
  })
})

describe('IndexedDB repository: clear', () => {
  it('removes all data and status', async () => {
    await repo.replaceAll(full())
    await repo.markExported('2026-12-27T21:00:00Z')
    await repo.clear()
    expect(await repo.load()).toBeUndefined()
    expect(await repo.getStatus()).toEqual({ changedSinceExport: false })
    for (const t of repo.db.tables) expect(await t.count()).toBe(0)
  })
})

describe('requestPersistentStorage', () => {
  it('reports unsupported when navigator.storage is unavailable', async () => {
    expect(await requestPersistentStorage()).toBe('unsupported')
  })
})
