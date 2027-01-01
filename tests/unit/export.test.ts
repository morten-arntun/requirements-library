import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { LibraryData } from '../../src/core/models'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { validateDomain } from '../../src/core/validation/validateDomain'
import { KEY_ORDER } from '../../src/import-export/canonical'
import { exportBackup, exportFileName, exportSharing, fileSlug, sharedContent } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { clone, libraryFrom, readRaw } from './helpers/fixtures'
import { withProject } from './helpers/projects'

const createdAt = '2026-12-27T19:08:00Z'

function shuffled(d: LibraryData): LibraryData {
  const rev = <T>(a: T[]) => [...a].reverse()
  return {
    library: d.library,
    categories: rev(d.categories),
    requirements: rev(d.requirements).map((r) => (r.categoryIds ? { ...r, categoryIds: rev(r.categoryIds) } : r)),
    requirementVersions: rev(d.requirementVersions).map((v) => Object.fromEntries(rev(Object.entries(v))) as typeof v),
    packages: rev(d.packages),
    packageVersions: rev(d.packageVersions),
    relations: rev(d.relations),
    projects: rev(d.projects),
    projectBaselines: rev(d.projectBaselines),
  }
}

describe('backup export', () => {
  it('is deterministic regardless of input order and key order', () => {
    const d = libraryFrom('valid/backup-large.json')
    expect(exportBackup(shuffled(d), { createdAt })).toBe(exportBackup(d, { createdAt }))
  })
  it('uses 2-space indent, LF, a final newline and no tabs/CR/BOM', () => {
    const out = exportBackup(libraryFrom(), { createdAt })
    expect(out.endsWith('}\n')).toBe(true)
    expect(out).not.toMatch(/\r|\t|^\ufeff/)
    expect(out.split('\n')[1]).toBe('  "schemaVersion": "1.6",')
  })
  it('validates against the schema and domain checks', () => {
    const doc = JSON.parse(exportBackup(libraryFrom('valid/backup-large.json'), { createdAt }))
    expect(ajvValidator.validateDocument(doc).issues).toEqual([])
    expect(validateDomain(doc)).toEqual([])
    expect(doc.header).toMatchObject({ fileType: 'backup', redacted: false, title: 'Demo facility library' })
    expect(doc.header.redactedFields).toBeUndefined()
  })
  it('omits null, undefined, empty strings, empty optional arrays and unknown properties', () => {
    const d = libraryFrom() as unknown as Record<string, any>
    d.library.description = ''
    d.categories[0].description = null
    d.requirements[0].categoryIds = []
    d.requirements[0].lifecycle = []
    d.requirements[0].internalFlag = true
    d.requirementVersions[0].sourceReference = undefined
    const out = exportBackup(d as LibraryData, { createdAt })
    expect(out).not.toMatch(/null|""|\[\]\s*,\s*"createdAt"|internalFlag|categoryIds": \[\]|lifecycle": \[\]/)
    expect(ajvValidator.validateDocument(JSON.parse(out)).valid).toBe(true)
  })
  it('keeps package tree order and sorts versions by requirementId then versionNumber', () => {
    const d = libraryFrom('valid/backup-large.json')
    const doc = JSON.parse(exportBackup(d, { createdAt }))
    expect(doc.packageVersions.map((p: { items: unknown }) => p.items)).toEqual(d.packageVersions.map((p) => p.items))
    const keys = doc.requirementVersions.map((v: { requirementId: string; versionNumber: number }) => `${v.requirementId}:${v.versionNumber}`)
    expect(keys).toEqual([...keys].sort())
    const codes = doc.requirements.filter((r: { code?: string }) => r.code).map((r: { code: string }) => r.code)
    expect(codes).toEqual([...codes].sort())
    expect(doc.requirements.at(-1).code).toBeUndefined() // uncoded requirements after coded ones
  })
  it('does not mutate the input', () => {
    const d = libraryFrom('valid/backup-large.json')
    const before = clone(d)
    exportBackup(shuffled(d), { createdAt })
    exportSharing(d, { anonymiseAuthor: true, omitSourceReferences: true, createdAt })
    expect(d).toEqual(before)
  })
  it('includes an optional header comment', () => {
    expect(JSON.parse(exportBackup(libraryFrom(), { createdAt, comment: ' Weekly backup ' })).header.comment).toBe('Weekly backup')
  })
  it('defaults createdAt to the current time with second precision', () => {
    expect(JSON.parse(exportBackup(libraryFrom())).header.createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  })
})

describe('property order matches the schemas', () => {
  const schema = (f: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'schemas', f), 'utf8'))
  const props = (s: { properties: object }) => Object.keys(s.properties)
  const cases: [string, readonly string[], string[]][] = [
    ['library', KEY_ORDER.library, props(schema('library.schema.json'))],
    ['category', KEY_ORDER.category, props(schema('category.schema.json'))],
    ['requirement', KEY_ORDER.requirement, props(schema('requirement.schema.json'))],
    ['lifecycleEvent', KEY_ORDER.lifecycleEvent, props(schema('requirement.schema.json').$defs.lifecycleEvent)],
    ['requirementVersion', KEY_ORDER.requirementVersion, props(schema('requirement-version.schema.json'))],
    ['package', KEY_ORDER.package, props(schema('package.schema.json'))],
    ['packageVersion', KEY_ORDER.packageVersion, props(schema('package-version.schema.json'))],
    ['section', KEY_ORDER.section, props(schema('package-version.schema.json').$defs.section)],
    ['requirementRef', KEY_ORDER.requirementRef, props(schema('package-version.schema.json').$defs.requirementRef)],
    ['relation', KEY_ORDER.relation, props(schema('relation.schema.json'))],
    ['author', KEY_ORDER.author, props(schema('common.schema.json').$defs.author)],
    ['header', KEY_ORDER.header, props(schema('document.schema.json').$defs.header)],
    ['document', KEY_ORDER.document, props(schema('document.schema.json')).filter((k) => !['$schema', 'files'].includes(k))],
  ]
  for (const [name, ours, theirs] of cases) it(name, () => expect([...ours]).toEqual(theirs))
})

describe('sharing export', () => {
  const data = () => libraryFrom('valid/backup-large.json')
  const names = (d: LibraryData) =>
    new Set([
      ...d.requirementVersions.map((v) => v.author.name),
      ...d.packageVersions.map((v) => v.author.name),
      ...d.requirements.flatMap((r) => (r.lifecycle ?? []).map((e) => e.author.name)),
    ].filter(Boolean) as string[])
  const sources = (d: LibraryData) => d.requirementVersions.map((v) => v.sourceReference).filter(Boolean) as string[]

  it('fixture data actually contains names and source references', () => {
    expect(names(data()).size).toBeGreaterThan(0)
    expect(sources(data()).length).toBeGreaterThan(0)
  })

  it('anonymised and without source references: values are gone and the file validates', () => {
    const d = data()
    const out = exportSharing(d, { anonymiseAuthor: true, omitSourceReferences: true, createdAt })
    for (const n of names(d)) expect(out).not.toContain(n)
    for (const s of sources(d)) expect(out).not.toContain(s)
    expect(out).not.toContain('"sourceReference":')
    expect(out).not.toContain('"name": "Ola')
    const doc = JSON.parse(out)
    expect(doc.header).toMatchObject({ fileType: 'sharing', redacted: true, redactedFields: ['author.name', 'drafts', 'sourceReference'] })
    expect(ajvValidator.validateDocument(doc).issues).toEqual([])
    expect(validateDomain(doc)).toEqual([])
    // Titles/roles are kept
    expect(out).toContain('"title": "Security architect"')
  })

  it('only anonymised', () => {
    const d = data()
    const doc = JSON.parse(exportSharing(d, { anonymiseAuthor: true, createdAt }))
    expect(doc.header.redactedFields).toEqual(['author.name', 'drafts'])
    expect(doc.requirementVersions.filter((v: { sourceReference?: string }) => v.sourceReference)).toHaveLength(sources(sharedContent(d).data).length)
    for (const n of names(d)) expect(JSON.stringify(doc)).not.toContain(n)
  })

  it('only without source references', () => {
    const d = data()
    const out = exportSharing(d, { omitSourceReferences: true, createdAt })
    const doc = JSON.parse(out)
    expect(doc.header.redactedFields).toEqual(['drafts', 'sourceReference'])
    expect(out).not.toContain('"sourceReference":')
    expect(names(doc).size).toBe(names(d).size)
  })

  it('without options only drafts (and projects) are removed', () => {
    const doc = JSON.parse(exportSharing(data(), { createdAt }))
    expect(doc.header).toMatchObject({ fileType: 'sharing', redacted: true, redactedFields: ['drafts'] })
    expect(ajvValidator.validateDocument(doc).valid).toBe(true)
  })

  it('a library with only published content and no projects is a non-redacted sharing file', () => {
    const d = data()
    const published = sharedContent(d).data
    const doc = JSON.parse(exportSharing(published, { createdAt }))
    expect(doc.header).toMatchObject({ fileType: 'sharing', redacted: false })
    expect(doc.header.redactedFields).toBeUndefined()
  })

  it('never shares drafts, and leaves out projects unless asked', () => {
    const d = withProject(libraryFrom('valid/backup-large.json'))
    expect(d.requirementVersions.some((v) => v.status === 'draft')).toBe(true)
    const doc = JSON.parse(exportSharing(d, { createdAt }))
    expect(doc.requirementVersions.every((v: { status: string }) => v.status === 'published')).toBe(true)
    expect(doc.packageVersions.every((v: { status: string }) => v.status === 'published')).toBe(true)
    expect(doc.projects).toEqual([])
    expect(doc.projectBaselines ?? []).toEqual([])
    expect(doc.header.redactedFields).toEqual(['drafts', 'projects'])
    expect(validateDomain(doc)).toEqual([])
    const withProjects = JSON.parse(exportSharing(d, { createdAt, includeProjects: true }))
    expect(withProjects.projects.length).toBe(d.projects.length)
    expect(withProjects.header.redactedFields).toEqual(['drafts'])
    expect(validateDomain(withProjects)).toEqual([])
  })

  it('replaces a name-only author with a title so the schema still holds', () => {
    const d = libraryFrom()
    d.requirementVersions[0].author = { name: 'Only Name' }
    const out = exportSharing(d, { anonymiseAuthor: true, createdAt, anonymousAuthorTitle: 'Anonym' })
    expect(out).not.toContain('Only Name')
    expect(JSON.parse(out).requirementVersions[0].author).toEqual({ title: 'Anonym' })
    expect(ajvValidator.validateDocument(JSON.parse(out)).valid).toBe(true)
  })

  it('matches the committed sharing fixture for backup-full', () => {
    const out = exportSharing(libraryFrom(), { anonymiseAuthor: true, omitSourceReferences: true, createdAt })
    expect(JSON.parse(out)).toEqual(JSON.parse(readRaw('valid/sharing-redacted.json')))
  })

  it('imports with a redaction warning', () => {
    const p = planImport(exportSharing(data(), { anonymiseAuthor: true, createdAt }), { validator: ajvValidator })
    expect(p.ok).toBe(true)
    expect(p.warnings.map((w) => w.code)).toContain('import.redactedFile')
  })
})

describe('file names', () => {
  it('uses prefix, kind and UTC date', () => {
    const d = libraryFrom()
    const at = new Date(2027, 0, 1, 13, 1)
    const slug = fileSlug(d.library.name)
    expect(exportFileName(d, 'backup', at)).toBe(`${slug}-sikkerhetskopi-2027-01-01-1301.json`)
    expect(exportFileName(d, 'sharing', at)).toBe(`${slug}-deling-2027-01-01-1301.json`)
    const org = { library: { ...d.library, name: 'SD-krav', organization: 'Bergen kommune, Etat for bygg og eiendom' } }
    expect(exportFileName(org, 'backup', at)).toBe('bergen-kommune-etat-for-bygg-og-eiendom-sd-krav-sikkerhetskopi-2027-01-01-1301.json')
    expect(fileSlug('Ærlig Øst Å/B   ')).toBe('aerlig-ost-a-b')
    expect(fileSlug('x'.repeat(60))).toHaveLength(40)
    expect(exportFileName({ library: { ...d.library, name: '***' } }, 'backup', at)).toMatch(new RegExp(`^${d.library.prefix.toLowerCase()}-sikkerhetskopi-`))
  })
})

describe('all valid fixtures are already in canonical form', () => {
  for (const f of readdirSync(join(import.meta.dirname, '..', 'fixtures', 'valid')).filter((f) => f.startsWith('backup'))) {
    it(f, () => {
      const raw = readRaw('valid/' + f)
      const doc = JSON.parse(raw)
      expect(exportBackup(doc, { createdAt: doc.header.createdAt })).toBe(raw)
    })
  }
})
