import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { exportBackup, exportSharing } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { createMigrator, MIGRATABLE_SCHEMA_VERSIONS, migrateDocument, migratePackageVersion } from '../../src/import-export/migrate'
import { createIndexedDbRepository } from '../../src/storage/indexeddb'
import { STORES_V1 } from '../../src/storage/indexeddb/db'
import { fixturesDir, readDoc, readRaw } from './helpers/fixtures'
import { classifyFormat } from '../../src/import-export/migrate'

describe('schema compatibility', () => {
  const supported = ['1.0', '1.2', '1.4']
  it.each([
    ['1.4', 'compatible'], ['1.2', 'upgrade_available'], ['1.7', 'newer_unsupported'],
    ['1.10', 'newer_unsupported'], ['2.0', 'newer_unsupported'], ['0.9', 'legacy_unsupported'],
    ['1.3', 'legacy_unsupported'], ['01.4', 'invalid_version'], ['1.4.0', 'invalid_version'],
    [1.4, 'invalid_version'], [undefined, 'invalid_version'], [null, 'invalid_version'],
  ])('classifies %j against 1.4', (value, state) => {
    expect(classifyFormat(value, supported)).toMatchObject({ state, current: '1.4' })
  })
})

const plan = (text: string) => planImport(text, { validator: ajvValidator })
const legacy = readdirSync(join(fixturesDir, 'legacy-1.0'))

describe('ordered migrations on a temporary copy', () => {
  const versions = ['1.1', '1.2', '1.3', '1.4']
  const source = { schemaVersion: '1.1', history: ['original'] }
  const steps = versions.slice(1).map((to, i) => ({
    from: versions[i], to,
    convert(doc: Record<string, unknown>) {
      const history = doc.history as string[]
      history.push(to)
      return { ...doc, schemaVersion: to }
    },
  }))
  const valid = { validateDocument: () => ({ valid: true, issues: [] }) }

  it('checks every version once in order and leaves the source unchanged', () => {
    const seen: string[] = []
    const result = createMigrator(versions, steps)(source, {
      validateDocument(data, version) {
        seen.push(version!)
        expect(data).toMatchObject({ schemaVersion: version })
        return valid.validateDocument()
      },
    })
    expect(seen).toEqual(versions)
    expect(result).toMatchObject({ ok: true, from: '1.1', compatibility: { state: 'upgrade_available' }, document: { schemaVersion: '1.4', history: ['original', '1.2', '1.3', '1.4'] } })
    expect(source.history).toEqual(['original'])
  })

  it('rejects missing, duplicate or out-of-order registrations', () => {
    expect(() => createMigrator(versions, steps.slice(1))).toThrow()
    expect(() => createMigrator(versions, [...steps].reverse())).toThrow()
    expect(() => createMigrator(['1.1', '1.1'], [])).toThrow()
  })

  it('stops at the first invalid target and preserves its field path', () => {
    const seen: string[] = []
    const result = createMigrator(versions, steps)(source, {
      validateDocument(_data, version) {
        seen.push(version!)
        return version === '1.2' ? { valid: false, issues: [
          { path: '/history', code: 'schema.type', params: {}, severity: 'error' },
        ] } : valid.validateDocument()
      },
    })
    expect(seen).toEqual(['1.1', '1.2'])
    expect(result).toMatchObject({ ok: false, issues: [{ params: { from: '1.1', to: '1.2' } }, { path: '/history' }] })
  })

  it('discards partial work on a thrown second step or wrong target version', () => {
    for (const convert of [() => { throw new Error('second step') }, () => ({ schemaVersion: '1.4' })]) {
      const result = createMigrator(versions, [steps[0], { ...steps[1], convert }, steps[2]])(source, valid)
      expect(result).toMatchObject({ ok: false, issues: [{ code: 'import.migrationFailed', params: { from: '1.2', to: '1.3' } }] })
      expect(result).not.toHaveProperty('document')
      expect(source.history).toEqual(['original'])
    }
  })
})

describe('file format migration 1.0 -> 1.1 -> 1.2 -> 1.3 -> 1.4 -> 1.5 -> 1.6', () => {
  it('imports 1.5 unchanged and rejects origin under the old contract', () => {
    const original = readRaw('legacy-1.5/backup-full.json')
    const doc = JSON.parse(original)
    const p = plan(original)
    expect(p.result!.requirements).toEqual(doc.requirements)
    expect(p.warnings).toContainEqual(expect.objectContaining({ code: 'import.migrated', params: { from: '1.5', to: '1.6' } }))
    const r = { ...doc.requirements[0], origin: { libraryId: doc.library.id, libraryName: 'X', importedAt: '2027-01-01T00:00:00Z' } }
    expect(plan(JSON.stringify({ ...doc, requirements: [r, ...doc.requirements.slice(1)] })).ok).toBe(false)
  })
  it('imports 1.4 unchanged and rejects the new optional fields under the old contract', () => {
    const original = readRaw('legacy-1.4/backup-full.json')
    const doc = JSON.parse(original)
    const p = plan(original)
    expect(p.result!.library).toEqual(doc.library)
    expect(p.result!.packageVersions).toEqual(doc.packageVersions)
    expect(p.warnings).toContainEqual(expect.objectContaining({ code: 'import.migrated', params: { from: '1.4', to: '1.6' } }))
    expect(plan(JSON.stringify({ ...doc, library: { ...doc.library, organization: 'Bergen kommune' } })).ok).toBe(false)
  })
  it('imports 1.3 unchanged and rejects a figure block under the old contract', () => {
    const original = readRaw('legacy-1.3/backup-full.json')
    const doc = JSON.parse(original)
    const p = plan(original)
    expect(p.result!.requirementVersions).toEqual(doc.requirementVersions)
    expect(p.warnings).toContainEqual(expect.objectContaining({ code: 'import.migrated', params: { from: '1.3', to: '1.6' } })) // via 1.4 and 1.5
    doc.requirementVersions[0].contentBlocks = [{ id: '0d0c0000-0000-4000-8000-0000000000f1', type: 'illustration', format: 'svg', content: '<svg xmlns="http://www.w3.org/2000/svg"/>', sanitizationVersion: 'svg-static-1' }]
    expect(plan(JSON.stringify(doc)).ok).toBe(false)
  })
  it('imports 1.2 without inventing blocks and rejects a block under the old contract', () => {
    const original = readRaw('legacy-1.2/backup-full.json')
    const doc = JSON.parse(original)
    expect(plan(original).result!.requirementVersions).toEqual(doc.requirementVersions)
    doc.requirementVersions[0].contentBlocks = []
    expect(plan(JSON.stringify(doc)).ok).toBe(false)
  })
  it('round-trips string cells and Unicode references and rejects inconsistent blocks', () => {
    const doc = JSON.parse(readRaw('valid/backup-full.json'))
    const v = doc.requirementVersions[0]
    const id = '7da88100-5750-4e91-8096-58885cb1a721'
    const block = { id, type: 'table', title: 'Test', role: 'informative', headings: ['A', 'B'], rows: [['001', '1,20']] }
    v.contentBlocks = [block]
    v.text = 'A𝄞'
    v.blockReferences = [{ offset: 2, blockId: id }]
    const result = plan(JSON.stringify(doc))
    expect(result.ok).toBe(true)
    const roundTrip = plan(exportBackup(result.result!))
    expect(roundTrip.result!.requirementVersions.find(item => item.id === v.id)).toMatchObject(v)
    for (const invalid of [
      { contentBlocks: [block, block] }, { contentBlocks: [{ ...block, rows: [['A']] }] },
      { contentBlocks: [{ ...block, rows: [[1, 2]] }] }, { contentBlocks: [{ ...block, type: 'illustration' }] },
      { contentBlocks: [{ ...block, captionText: 'Unexpected' }] },
      { blockReferences: [{ offset: 3, blockId: id }] },
      { blockReferences: [{ offset: 2, blockId: id }, { offset: 1, blockId: id }] },
      { contentBlocks: [] },
    ]) {
      const bad = structuredClone(doc)
      Object.assign(bad.requirementVersions[0], invalid)
      expect(plan(JSON.stringify(bad)).ok, JSON.stringify(invalid)).toBe(false)
    }
  })
  it('upgrades 1.1 without assigning methods or changing historical data', () => {
    const original = readRaw('legacy-1.1/backup-full.json')
    const result = plan(original)
    expect(result.ok).toBe(true)
    expect(result.compatibility).toMatchObject({ source: '1.1', current: '1.6', state: 'upgrade_available' })
    expect(result.result!.requirementVersions).toEqual(JSON.parse(original).requirementVersions)
  })
  it('accepts only predefined verification methods and preserves each in backups', () => {
    const doc = JSON.parse(readRaw('valid/backup-full.json'))
    for (const method of ['analysis', 'inspection', 'test', 'demonstration', 'document_review']) {
      doc.requirementVersions[0].verificationMethod = method
      const p = plan(JSON.stringify(doc))
      expect(p.ok).toBe(true)
      expect(plan(exportBackup(p.result!)).result!.requirementVersions[0].verificationMethod).toBe(method)
    }
    doc.requirementVersions[0].verificationMethod = 'custom'
    expect(plan(JSON.stringify(doc)).issues).toContainEqual(expect.objectContaining({ path: '/requirementVersions/0/verificationMethod' }))
    doc.schemaVersion = '1.1'
    doc.requirementVersions[0].verificationMethod = 'test'
    expect(plan(JSON.stringify(doc)).ok).toBe(false)
  })
  it('registers all older versions', () => {
    expect(MIGRATABLE_SCHEMA_VERSIONS).toEqual(['1.0', '1.1', '1.2', '1.3', '1.4', '1.5'])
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
    expect(migrateDocument(doc, ajvValidator)).toMatchObject({ ok: true, document: doc, compatibility: { state: 'compatible' } })
    for (const schemaVersion of ['2.0', '0.9', undefined, 1.1, null]) {
      expect(migrateDocument({ ...doc, schemaVersion }, ajvValidator)).toMatchObject({
        ok: false, issues: [{ code: 'import.unsupportedSchemaVersion' }],
      })
    }
  })
  it('rejects an unknown schemaVersion on import', () => {
    const raw = readRaw('legacy-1.0/backup-full.json').replace('"schemaVersion": "1.0"', '"schemaVersion": "1.7"')
    const p = plan(raw)
    expect(p.ok).toBe(false)
    expect(p.issues[0]).toMatchObject({ path: '/schemaVersion', code: 'import.unsupportedSchemaVersion' })
  })

  for (const f of legacy) {
    it(`imports legacy ${f} and exports it as the 1.6 fixture`, () => {
      const raw = readRaw('legacy-1.0/' + f)
      expect(JSON.parse(raw).schemaVersion).toBe('1.0')
      const p = plan(raw)
      expect(p.issues).toEqual([])
      expect(p.ok).toBe(true)
      expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/schemaVersion', code: 'import.migrated', params: { from: '1.0', to: '1.6' } }))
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
