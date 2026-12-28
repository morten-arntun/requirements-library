import { describe, expect, it } from 'vitest'
import type { LibraryData } from '../../src/core/models'
import { MemoryRepository } from '../../src/storage/memoryRepository'

const library = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Test',
  prefix: 'NFK',
  createdAt: '2026-12-01T00:00:00Z',
  lastChange: '2026-12-01T00:00:00Z',
} as LibraryData['library']

const empty = (): LibraryData => ({
  library,
  categories: [],
  requirements: [],
  requirementVersions: [],
  packages: [],
  packageVersions: [],
  relations: [],
  projects: [],
  projectBaselines: [],
})

const cat = (id: string, name: string) =>
  ({ id, name, subjectPrefix: 'SD', nextSequenceNumber: 1, lastChange: '2026-12-01T00:00:00Z' }) as LibraryData['categories'][number]

describe('MemoryRepository', () => {
  it('starts empty with no changes', async () => {
    const repo = new MemoryRepository()
    expect(await repo.load()).toBeUndefined()
    expect(await repo.getStatus()).toEqual({ changedSinceExport: false })
  })

  it('replaceAll stores a copy and marks changes', async () => {
    const repo = new MemoryRepository({ now: () => '2026-12-27T10:00:00Z' })
    const data = empty()
    await repo.replaceAll(data)
    data.library.name = 'mutated'
    expect((await repo.load())!.library.name).toBe('Test')
    expect(await repo.getStatus()).toEqual({ lastSavedAt: '2026-12-27T10:00:00Z', changedSinceExport: true })
  })

  it('applyChanges upserts and deletes', async () => {
    const repo = new MemoryRepository({ initialData: empty() })
    await repo.applyChanges({ upsert: { categories: [cat('a', 'A'), cat('b', 'B')] } })
    await repo.applyChanges({ upsert: { categories: [cat('a', 'A2')] }, delete: { categories: ['b'] } })
    expect((await repo.load())!.categories.map((c) => c.name)).toEqual(['A2'])
  })

  it('applyChanges on an empty store needs a library and changes nothing on failure', async () => {
    const repo = new MemoryRepository()
    await expect(repo.applyChanges({ upsert: { categories: [cat('a', 'A')] } })).rejects.toThrow()
    expect(await repo.load()).toBeUndefined()
    expect((await repo.getStatus()).changedSinceExport).toBe(false)
    await repo.applyChanges({ library, upsert: { categories: [cat('a', 'A')] } })
    expect((await repo.load())!.categories).toHaveLength(1)
  })

  it('markExported clears changedSinceExport; clear resets everything', async () => {
    const repo = new MemoryRepository({ initialData: empty() })
    await repo.replaceAll(empty())
    await repo.markExported('2026-12-27T12:00:00Z')
    expect(await repo.getStatus()).toMatchObject({ lastExportedAt: '2026-12-27T12:00:00Z', changedSinceExport: false })
    await repo.clear()
    expect(await repo.load()).toBeUndefined()
    expect(await repo.getStatus()).toEqual({ changedSinceExport: false })
  })
})
