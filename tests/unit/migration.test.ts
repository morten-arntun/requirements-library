import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { exportBackup, exportSharing } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { MIGRATABLE_SCHEMA_VERSIONS, migrateDocument, migratePackageVersion } from '../../src/import-export/migrate'
import { createIndexedDbRepository } from '../../src/storage/indexeddb'
import { STORES_V1 } from '../../src/storage/indexeddb/db'
import { fixturesDir, readDoc, readRaw } from './helpers/fixtures'

const plan = (text: string) => planImport(text, { validator: ajvValidator })
const legacy = readdirSync(join(fixturesDir, 'legacy-1.0'))

describe('file format migration 1.0 -> 1.1', () => {
  it('knows exactly one older version', () => {
    expect(MIGRATABLE_SCHEMA_VERSIONS).toEqual(['1.0'])
  })
  it('migrates a package version: locked -> published, lockedAt -> publishedAt in the same key position', () => {
    const pv = { id: 'x', status: 'locked', revisionComment: 'c', createdAt: 'a', lockedAt: 'b', lastChange: 'b' }
    const out = migratePackageVersion(pv)
    expect(Object.keys(out)).toEqual(['id', 'status', 'revisionComment', 'createdAt', 'publishedAt', 'lastChange'])
    expect(out).toMatchObject({ status: 'published', publishedAt: 'b' })
    expect(pv.status).toBe('locked') // input not mutated
    expect(migratePackageVersion({ id: 'y', status: 'draft' })).toEqual({ id: 'y', status: 'draft' })
  })
  it('leaves current documents untouched and rejects unknown versions', () => {
    const doc = readDoc('valid/backup-full.json') as unknown as Record<string, unknown>
    expect(migrateDocument(doc)).toEqual({ ok: true, document: doc })
    expect(migrateDocument({ ...doc, schemaVersion: '2.0' })).toEqual({ ok: false, found: '2.0' })
    expect(migrateDocument({ ...doc, schemaVersion: '0.9' })).toEqual({ ok: false, found: '0.9' })
    const { schemaVersion: _s, ...noVersion } = doc
    expect(migrateDocument(noVersion)).toEqual({ ok: false, found: '' })
  })
  it('rejects an unknown schemaVersion on import', () => {
    const raw = readRaw('legacy-1.0/backup-full.json').replace('"schemaVersion": "1.0"', '"schemaVersion": "1.2"')
    const p = plan(raw)
    expect(p.ok).toBe(false)
    expect(p.issues[0]).toMatchObject({ path: '/schemaVersion', code: 'import.unsupportedSchemaVersion' })
  })

  for (const f of legacy) {
    it(`imports legacy ${f} and exports it as the 1.1 fixture`, () => {
      const raw = readRaw('legacy-1.0/' + f)
      expect(JSON.parse(raw).schemaVersion).toBe('1.0')
      const p = plan(raw)
      expect(p.issues).toEqual([])
      expect(p.ok).toBe(true)
      expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/schemaVersion', code: 'import.migrated', params: { from: '1.0', to: '1.1' } }))
      expect(JSON.stringify(p.result)).not.toMatch(/locked/)
      const expected = readRaw('valid/' + f)
      const doc = JSON.parse(expected)
      const exported =
        doc.header.fileType === 'backup'
          ? exportBackup(p.result!, { createdAt: doc.header.createdAt })
          : exportSharing(p.result!, {
              createdAt: doc.header.createdAt,
              anonymiseAuthor: doc.header.redactedFields?.includes('author.name'),
              omitSourceReferences: doc.header.redactedFields?.includes('sourceReference'),
            })
      if (doc.header.fileType === 'backup') expect(exported).toBe(expected)
      else expect(JSON.parse(exported).packageVersions).toEqual(doc.packageVersions)
    })
  }
})

describe('IndexedDB upgrade from Dexie version 1 (file format 1.0)', () => {
  it('converts locked package versions and adds empty project tables', async () => {
    const name = `reqlib-upgrade-${Date.now()}`
    const legacyDoc = readDoc('legacy-1.0/backup-large.json') as unknown as Record<string, unknown[]>
    const v1 = new Dexie(name)
    v1.version(1).stores(STORES_V1)
    await v1.open()
    for (const t of ['categories', 'requirements', 'requirementVersions', 'packages', 'packageVersions', 'relations'])
      await v1.table(t).bulkAdd(legacyDoc[t] as object[])
    await v1.table('library').add(legacyDoc.library as unknown as object)
    expect((await v1.table('packageVersions').toArray()).some((v) => v.status === 'locked')).toBe(true)
    v1.close()

    const repo = createIndexedDbRepository(name)
    const data = (await repo.load())!
    expect(repo.db.verno).toBe(2)
    expect(data.projects).toEqual([])
    expect(data.projectBaselines).toEqual([])
    const pv = data.packageVersions.find((v) => v.versionNumber === 1 && v.packageId.endsWith('018'))!
    expect(pv).toMatchObject({ status: 'published', publishedAt: '2026-11-01T13:10:00Z' })
    expect(pv).not.toHaveProperty('lockedAt')
    const expected = readDoc('valid/backup-large.json')
    const byId = (a: { id: string }[]) => [...a].sort((x, y) => (x.id < y.id ? -1 : 1))
    expect(byId(data.packageVersions)).toEqual(byId(expected.packageVersions))
    await repo.db.delete()
  })
})
