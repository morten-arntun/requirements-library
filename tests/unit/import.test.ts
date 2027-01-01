import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { config } from '../../src/config.generated'
import type { LibraryData } from '../../src/core/models'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { validateImport } from '../../src/core/validation/validateImport'
import { exportBackup, exportSharing } from '../../src/import-export/exportJson'
import { planImport, planImportFile } from '../../src/import-export/importJson'
import { clone, fixturesDir, libraryFrom, readDoc, readRaw, toBackupText } from './helpers/fixtures'

const validator = ajvValidator
const plan = (text: string | Uint8Array | ArrayBuffer, existing?: LibraryData, cfg = config) =>
  planImport(text, { validator, existing, config: cfg })
const codes = (issues: { code: string }[]) => issues.map((i) => i.code)
const NEW_ID = '99999999-9999-4999-8999-999999999999'

describe('import of valid fixtures into an empty library', () => {
  for (const f of readdirSync(join(fixturesDir, 'valid'))) {
    it(f, () => {
      const p = plan(readRaw('valid/' + f))
      expect(p.issues).toEqual([])
      expect(p.ok).toBe(true)
      const doc = readDoc('valid/' + f)
      expect(p.result!.requirementVersions).toHaveLength(doc.requirementVersions.length)
      expect(p.result!.relations).toEqual(doc.relations)
      expect(p.summary.requirements.new).toBe(doc.requirements.length)
      expect(p.summary.library.new).toBe(1)
    })
  }
  it('warns when a sharing file is used as a restore', () => {
    const p = plan(readRaw('valid/sharing-redacted.json'))
    expect(p.ok).toBe(true)
    expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/header', code: 'import.redactedFile' }))
  })
  it('warns about new subject areas', () => {
    const p = plan(readRaw('valid/backup-full.json'))
    expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/categories/0', code: 'import.newSubjectArea', params: { name: 'Building automation', prefix: 'SD' } }))
  })
  it('warns about codes with another library prefix', () => {
    const p = plan(readRaw('valid/backup-large.json'))
    expect(p.warnings).toContainEqual(expect.objectContaining({ code: 'import.otherLibraryPrefix', params: { prefix: 'OTHER', localPrefix: 'DEMO', count: 1 } }))
  })
})

describe('invalid fixtures are rejected without a result', () => {
  for (const f of readdirSync(join(fixturesDir, 'invalid'))) {
    it(f, () => {
      const p = plan(readRaw('invalid/' + f))
      expect(p.ok).toBe(false)
      expect(p.result).toBeUndefined()
      expect(p.issues.length).toBeGreaterThan(0)
    })
  }
})

describe('round trip', () => {
  for (const f of ['backup-full.json', 'backup-minimal.json', 'backup-large.json', 'backup-projects.json']) {
    it(`export -> import into empty -> export is byte-identical (${f})`, () => {
      const raw = readRaw('valid/' + f)
      const createdAt = readDoc('valid/' + f).header.createdAt
      const first = plan(raw)
      const exported = exportBackup(first.result!, { createdAt })
      expect(exported).toBe(raw)
      const second = plan(exported)
      expect(exportBackup(second.result!, { createdAt })).toBe(exported)
    })
  }
  it('re-importing the same backup into the restored library is all identical', () => {
    const raw = readRaw('valid/backup-large.json')
    const existing = plan(raw).result!
    const p = plan(raw, existing)
    expect(p.ok).toBe(true)
    for (const s of Object.values(p.summary)) expect([s.new, s.changed, s.conflicting, s.kept]).toEqual([0, 0, 0, 0])
    expect(p.result).toEqual(existing)
  })
})

describe('corrupt and partial files', () => {
  it('rejects invalid JSON', () => {
    const p = plan('{"schemaVersion": "1.0", ')
    expect(codes(p.issues)).toEqual(['import.invalidJson'])
    expect(p.issues[0].path).toBe('/')
  })
  it('rejects a truncated backup', () => {
    const raw = readRaw('valid/backup-full.json')
    expect(codes(plan(raw.slice(0, raw.length / 2)).issues)).toEqual(['import.invalidJson'])
  })
  it('rejects an empty file', () => expect(codes(plan('  \n').issues)).toEqual(['import.emptyFile']))
  it('rejects non-object JSON', () => {
    expect(codes(plan('[]').issues)).toEqual(['import.notAnObject'])
    expect(codes(plan('null').issues)).toEqual(['import.notAnObject'])
    expect(codes(plan('"text"').issues)).toEqual(['import.notAnObject'])
  })
  it('rejects unknown or missing schema versions', () => {
    expect(plan('{"schemaVersion":"2.0"}').issues[0]).toMatchObject({ path: '/schemaVersion', code: 'import.unsupportedSchemaVersion' })
    expect(codes(plan('{}').issues)).toEqual(['import.unsupportedSchemaVersion'])
  })
  it('rejects invalid UTF-8 bytes', () => {
    expect(codes(plan(new Uint8Array([0x7b, 0xff, 0x7d])).issues)).toEqual(['import.invalidEncoding'])
  })
  it('accepts bytes and a UTF-8 BOM', () => {
    const bytes = new TextEncoder().encode('\ufeff' + readRaw('valid/backup-full.json'))
    expect(plan(bytes).ok).toBe(true)
    expect(plan(bytes.buffer as ArrayBuffer).ok).toBe(true)
  })
  it('reports schema errors with JSON Pointer paths', () => {
    const p = plan(readRaw('invalid/missing-title.json'))
    expect(p.issues.map((i) => i.path)).toContain('/requirementVersions/0/title')
  })
  it('rejects broken references from domain checks', () => {
    const d = libraryFrom()
    d.relations[0].targetRequirementId = NEW_ID
    const p = plan(toBackupText(d))
    expect(p.issues).toContainEqual(expect.objectContaining({ path: '/relations/0/targetRequirementId', code: 'domain.unresolvedReference' }))
    expect(p.result).toBeUndefined()
  })
  it('rejects file types that are not single-file imports', () => {
    const doc = readDoc('valid/backup-full.json') as unknown as Record<string, unknown>
    const pkgDoc = {
      schemaVersion: '1.1',
      header: { ...(doc.header as object), fileType: 'package' },
      library: doc.library,
      packages: doc.packages,
      packageVersions: doc.packageVersions,
    }
    expect(codes(plan(JSON.stringify(pkgDoc)).issues)).toEqual(['import.unsupportedFileType'])
  })
  it('does not mutate an existing library on failure', () => {
    const existing = libraryFrom()
    const before = clone(existing)
    plan('{', existing)
    plan(toBackupText({ ...libraryFrom(), relations: [] }), existing)
    expect(existing).toEqual(before)
  })
})

describe('size and object limits', () => {
  const tiny = { ...config, maxImportFileSizeMB: 0.001 } // ~1 KB
  it('rejects oversized strings and bytes', () => {
    const raw = readRaw('valid/backup-full.json')
    expect(plan(raw, undefined, tiny).issues[0]).toMatchObject({ code: 'import.fileTooLarge', params: { maxMB: 0.001 } })
    expect(codes(plan(new TextEncoder().encode(raw), undefined, tiny).issues)).toEqual(['import.fileTooLarge'])
  })
  it('counts UTF-8 bytes, not characters', () => {
    const limit = { ...config, maxImportFileSizeMB: 100 / 1024 / 1024 } // 100 bytes
    expect(codes(validateImport('ø'.repeat(60), { validator, config: limit }).issues)).toEqual(['import.fileTooLarge'])
  })
  it('rejects an oversized file before reading it', async () => {
    let read = false
    const blob = { size: 30 * 1024 * 1024, arrayBuffer: async () => ((read = true), new ArrayBuffer(0)) } as unknown as Blob
    const p = await planImportFile(blob, { validator })
    expect(codes(p.issues)).toEqual(['import.fileTooLarge'])
    expect(read).toBe(false)
  })
  it('imports a Blob', async () => {
    const p = await planImportFile(new Blob([readRaw('valid/backup-full.json')]), { validator })
    expect(p.ok).toBe(true)
  })
  it('rejects too many objects before schema validation', () => {
    let called = false
    const spy = { validateDocument: (d: unknown) => ((called = true), validator.validateDocument(d)) }
    const p = planImport(readRaw('valid/backup-full.json'), { validator: spy, config: { ...config, maxImportObjects: 3 } })
    expect(codes(p.issues)).toEqual(['domain.tooManyObjects'])
    expect(called).toBe(false)
  })
  it('rejects texts over the maximum length', () => {
    const d = libraryFrom()
    d.requirementVersions[1].text = 'x'.repeat(config.maxRequirementTextLength + 1)
    expect(codes(plan(toBackupText(d)).issues)).toContain('domain.textTooLong')
  })
  it('warns about long texts', () => {
    const d = libraryFrom()
    d.requirementVersions[1].text = 'x'.repeat(config.warnRequirementTextLength + 1)
    const p = plan(toBackupText(d))
    expect(p.ok).toBe(true)
    expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/requirementVersions/1/text', code: 'domain.longText' }))
  })
})

describe('comparison with an existing library', () => {
  const existing = () => plan(readRaw('valid/backup-full.json')).result!

  it('classifies new, identical, changed and kept objects', () => {
    const lib = existing()
    const d = libraryFrom()
    d.requirementVersions[1].text = 'Changed draft text.' // draft: allowed
    d.categories[0].name = 'Building automation and control' // category: allowed
    d.relations = [] // relation only in library: kept
    d.packages.push({ id: NEW_ID, code: 'NEW-PKG', name: 'New', createdAt: '2026-12-27T19:00:00Z', lastChange: '2026-12-27T19:00:00Z' })
    const p = plan(toBackupText(d), lib)
    expect(p.issues).toEqual([])
    expect(p.summary.requirementVersions).toEqual({ new: 0, identical: 2, changed: 1, conflicting: 0, kept: 0 })
    expect(p.summary.categories).toMatchObject({ changed: 1, identical: 1 })
    expect(p.summary.packages).toMatchObject({ new: 1, identical: 1 })
    expect(p.summary.relations).toMatchObject({ kept: 1 })
    expect(p.summary.library).toMatchObject({ identical: 1 })
    expect(p.result!.relations).toHaveLength(1)
    expect(p.result!.requirementVersions.find((v) => v.versionNumber === 2)!.text).toBe('Changed draft text.')
    expect(p.changes).toContainEqual({ collection: 'requirementVersions', id: d.requirementVersions[1].id, kind: 'changed', path: '/requirementVersions/1' })
  })

  const conflictCases: [string, (d: LibraryData) => void, string, string][] = [
    ['changed published version', (d) => (d.requirementVersions[0].text = 'Rewritten history.'), '/requirementVersions/0', 'import.publishedVersionChanged'],
    ['edited revision comment', (d) => (d.requirementVersions[2].revisionComment = 'Edited comment'), '/requirementVersions/2', 'import.publishedVersionChanged'],
    ['changed published package version', (d) => d.packageVersions[0].items.pop(), '/packageVersions/0', 'import.publishedPackageVersionChanged'],
    ['changed code', (d) => (d.requirements[0].code = 'NFK-SD-0000'), '/requirements/0', 'import.codeChanged'],
    ['removed lifecycle event', (d) => delete d.requirements[1].lifecycle, '/requirements/1', 'import.lifecycleChanged'],
    ['edited lifecycle event', (d) => (d.requirements[1].lifecycle![0].comment = 'Other'), '/requirements/1', 'import.lifecycleChanged'],
    ['ID used by another collection', (d) => (d.relations[0].id = d.packages[0].id), '/relations/0/id', 'domain.duplicateId'],
  ]
  for (const [name, f, path, code] of conflictCases) {
    it(`cancels the import on conflict: ${name}`, () => {
      const lib = existing()
      const before = clone(lib)
      const d = libraryFrom()
      f(d)
      const p = plan(toBackupText(d), lib)
      expect(p.ok).toBe(false)
      expect(p.result).toBeUndefined()
      expect(p.issues).toContainEqual(expect.objectContaining({ path, code }))
      expect(lib).toEqual(before)
    })
  }

  it('cancels the import when nextSequenceNumber would decrease', () => {
    const lib = existing()
    lib.categories[0].nextSequenceNumber = 7
    const p = plan(readRaw('valid/backup-full.json'), lib)
    expect(p.ok).toBe(false)
    expect(p.issues).toContainEqual(expect.objectContaining({ path: '/categories/0', code: 'import.sequenceNumberDecreased' }))
  })

  it('flags an ID that exists in another collection of the library', () => {
    const lib = existing()
    const d = libraryFrom()
    d.relations[0].id = lib.packages[0].id
    d.packages = []
    d.packageVersions = []
    const p = plan(toBackupText(d), { ...lib, packageVersions: [] })
    expect(p.issues).toContainEqual(expect.objectContaining({ path: '/relations/0/id', code: 'import.idCollision' }))
    expect(p.summary.relations.conflicting).toBe(1)
  })

  it('allows extending lifecycle history', () => {
    const d = libraryFrom()
    d.requirements[1].lifecycle!.push({ status: 'active', comment: 'Back again', author: { title: 'Engineer' }, at: '2026-12-27T18:50:00Z' })
    d.requirements[1].lastChange = '2026-12-27T18:50:00Z'
    const p = plan(toBackupText(d), existing())
    expect(p.issues).toEqual([])
    expect(p.summary.requirements.changed).toBe(1)
  })

  it('allows publishing a local draft via import', () => {
    const d = libraryFrom()
    Object.assign(d.requirementVersions[1], { status: 'published', revisionComment: 'Second', publishedAt: '2026-12-27T18:35:00Z', lastChange: '2026-12-27T18:35:00Z' })
    expect(plan(toBackupText(d), existing()).ok).toBe(true)
  })

  it('treats a code used by a different requirement as a conflict', () => {
    const lib = existing()
    const d = libraryFrom()
    // Same code, different UUID: replace requirement 2 identity entirely
    const oldId = d.requirements[1].id
    d.requirements[1].id = NEW_ID
    for (const v of d.requirementVersions) if (v.requirementId === oldId) v.requirementId = NEW_ID
    d.requirementVersions[2].id = '99999999-9999-4999-8999-999999999998'
    d.packageVersions = []
    d.packages = []
    d.relations = []
    const p = plan(toBackupText(d), lib)
    expect(p.ok).toBe(false)
    const dup = p.issues.find((i) => i.code === 'domain.duplicateCode')!
    expect(dup.params).toMatchObject({ conflict: true, code: 'NFK-SD-0002' })
    // One side points into the file, the other into the existing library
    expect([dup.params.source, dup.params.firstSource].sort()).toEqual(['import', 'library'])
  })

  it('treats a second draft against the library as a conflict', () => {
    const lib = existing()
    const d = libraryFrom()
    d.requirementVersions[1].id = NEW_ID // other draft v2 for the same requirement
    const p = plan(toBackupText(d), lib)
    expect(p.ok).toBe(false)
    expect(codes(p.issues)).toContain('domain.duplicateVersionNumber')
    expect(p.issues.every((i) => i.params.conflict)).toBe(true)
  })

  it('keeps the local library identity when importing another library', () => {
    const lib = existing()
    const other = readRaw('valid/backup-large.json')
    const p = plan(other, lib)
    expect(p.ok).toBe(true)
    expect(p.result!.library).toEqual(lib.library)
    expect(p.summary.library.kept).toBe(1)
    expect(codes(p.warnings)).toContain('import.differentLibrary')
    expect(p.warnings).toContainEqual(expect.objectContaining({ code: 'import.otherLibraryPrefix', params: expect.objectContaining({ prefix: 'DEMO', localPrefix: 'NFK' }) }))
    expect(p.result!.requirements).toHaveLength(lib.requirements.length + readDoc('valid/backup-large.json').requirements.length)
  })

  it('a sharing file conflicts with the full published history it was made from', () => {
    const lib = existing()
    const sharing = exportSharing(lib, { anonymiseAuthor: true })
    const p = plan(sharing, lib)
    expect(p.ok).toBe(false)
    expect(codes(p.issues)).toContain('import.publishedVersionChanged')
    expect(codes(p.warnings)).toContain('import.redactedFile')
  })
})

describe('review warnings', () => {
  it('warns about the same title and identical content on different requirements', () => {
    const d = libraryFrom()
    d.requirementVersions[2].title = 'BACnet  device instance numbers '.trim()
    d.requirementVersions[2].text = d.requirementVersions[1].text
    d.requirementVersions[2].obligation = 'shall'
    const p = plan(toBackupText(d))
    expect(p.ok).toBe(true)
    expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/requirementVersions/2/title', code: 'import.duplicateTitle', params: expect.objectContaining({ others: expect.stringMatching(/^NFK-SD-0001 «.+»$/) }) }))
    // Never a raw ID, even for drafts without a code
    for (const w of p.warnings.filter((w) => w.code === 'import.duplicateTitle' || w.code === 'import.identicalContent'))
      expect(String(w.params.others) + String(w.params.name)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/)
    expect(p.warnings).toContainEqual(expect.objectContaining({ path: '/requirementVersions/2/text', code: 'import.identicalContent' }))
  })
  it('does not warn about titles for an unrelated library import', () => {
    expect(codes(plan(readRaw('valid/backup-full.json')).warnings)).not.toContain('import.duplicateTitle')
  })
})
