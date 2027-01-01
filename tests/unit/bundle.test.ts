import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { bundleContents, toBundle } from '../../src/import-export/bundle'
import { planImport } from '../../src/import-export/importJson'
import type { LibraryDocument, PackageNode } from '../../src/core/models'

const file = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-full.json'))
const author = { name: 'Test' }
let n = 0
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

describe('krav og kravpakker import', () => {
  it('as is keeps requirements and packages but drops projects', () => {
    const plan = planImport(file, { validator: ajvValidator, transform: (d) => toBundle(d, { mode: 'asIs', author, now: '2026-12-31T00:00:00Z', newId }) })
    expect(plan.issues).toEqual([])
    const doc = JSON.parse(file.toString()) as LibraryDocument
    expect(plan.result!.requirements.length).toBe(doc.requirements.length)
    expect(plan.result!.projects).toEqual([])
  })
  it('drafts: active requirements become new drafts without codes, packages become drafts, and it can be imported twice', () => {
    const transform = (d: LibraryDocument) => toBundle(d, { mode: 'drafts', author, now: '2026-12-31T00:00:00Z', newId })
    const first = planImport(file, { validator: ajvValidator, transform })
    expect(first.issues).toEqual([])
    const r = first.result!
    expect(r.requirements.every((x) => !x.code && !x.lifecycle)).toBe(true)
    expect(r.requirementVersions.every((v) => v.status === 'draft' && v.versionNumber === 1)).toBe(true)
    expect(r.packageVersions.every((v) => v.status === 'draft')).toBe(true)
    const second = planImport(file, {
      validator: ajvValidator,
      existing: r,
      transform: (d) => toBundle(d, { mode: 'drafts', existing: r, author, now: '2026-12-31T00:00:00Z', newId }),
    })
    expect(second.issues).toEqual([])
    expect(second.result?.requirements.length ?? 0).toBe(r.requirements.length * 2)
    expect(new Set(second.result!.packages.map((p) => p.code)).size).toBe(second.result!.packages.length)
  })
})

describe('«Hent krav fra andre»: selection, published only, subject mapping and a new library', () => {
  const large = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'valid', 'backup-large.json'))
  const src = JSON.parse(large.toString()) as LibraryDocument
  const now = '2027-01-01T12:00:00Z'
  const plan = (o: Partial<Parameters<typeof toBundle>[1]>, existing?: Parameters<typeof planImport>[1]['existing']) =>
    planImport(large, { validator: ajvValidator, existing, transform: (d) => toBundle(d, { mode: 'asIs', author, now, newId, ...o }) })

  it('never takes drafts: only published versions, packages with a published version', () => {
    const r = plan({ newLibrary: { name: 'Mitt', prefix: 'MIT' } }).result!
    expect(r.requirementVersions.every((v) => v.status === 'published')).toBe(true)
    expect(r.packageVersions.every((v) => v.status === 'published')).toBe(true)
  })

  it('a chosen package brings every requirement it references, also from unchosen subject areas', () => {
    const pkg = src.packages.find((p) => src.packageVersions.some((v) => v.packageId === p.id && v.status === 'published'))!
    const p = plan({ selection: { packageIds: [pkg.id], subjectIds: [] }, newLibrary: { name: 'Mitt', prefix: 'MIT' } })
    expect(p.issues).toEqual([])
    const r = p.result!
    expect(r.packages.map((x) => x.id)).toEqual([pkg.id])
    const have = new Set(r.requirementVersions.map((v) => v.id))
    for (const v of r.packageVersions) for (const id of JSON.stringify(v.items).match(/[0-9a-f-]{36}/g) ?? []) if (src.requirementVersions.some((x) => x.id === id)) expect(have.has(id)).toBe(true)
    expect(r.requirements.length).toBeLessThan(src.requirements.length)
  })

  it('a chosen subject area takes its requirements and no packages when none are chosen', () => {
    const area = src.categories.find((c) => !c.parentId && src.requirements.some((r) => r.primarySubjectAreaId === c.id))!
    const r = plan({ selection: { packageIds: [], subjectIds: [area.id] }, newLibrary: { name: 'Mitt', prefix: 'MIT' } }).result!
    expect(r.packages).toEqual([])
    expect(r.requirements.length).toBeGreaterThan(0)
  })

  it('without a library the content goes into a new library of your own, not the source', () => {
    const r = plan({ newLibrary: { name: 'Mitt bibliotek', prefix: 'mb', organization: 'Bodø kommune' } }).result!
    expect(r.library).toMatchObject({ name: 'Mitt bibliotek', prefix: 'MB', organization: 'Bodø kommune' })
    expect(r.library.id).not.toBe(src.library.id)
  })

  it('drafts: a source subject area can be mapped to a local one', () => {
    const areas = src.categories.filter((c) => !c.parentId && src.requirements.some((r) => r.primarySubjectAreaId === c.id))
    const [a, b] = areas
    const local = plan({ newLibrary: { name: 'Mitt', prefix: 'MIT' }, selection: { packageIds: [], subjectIds: [b.id] } }).result!
    const p = planImport(large, {
      validator: ajvValidator,
      existing: local,
      transform: (d) => toBundle(d, { mode: 'drafts', author, now, newId, existing: local, selection: { packageIds: [], subjectIds: [a.id] }, subjectMap: { [a.id]: b.id } }),
    })
    expect(p.issues).toEqual([])
    const imported = p.result!.requirements.filter((r) => !local.requirements.some((x) => x.id === r.id))
    expect(imported.length).toBeGreaterThan(0)
    expect(imported.every((r) => r.primarySubjectAreaId === b.id)).toBe(true)
  })
})

describe('bundle contents and counts', () => {
  it('counts as drafts skip withdrawn requirements, and packages list the subject areas they pull in', async () => {
    const { buildDemoLibrary } = await import('../../src/demo/demoLibrary')
    const d = buildDemoLibrary()
    const doc = { ...d, header: { fileType: 'backup', libraryId: d.library.id } } as unknown as LibraryDocument
    const asIs = bundleContents(doc, 'asIs')
    const drafts = bundleContents(doc, 'drafts')
    const ot = (c: typeof asIs) => c.subjects.find((x) => x.subjectPrefix === 'OT')!.requirements
    expect(ot(drafts)).toBeLessThanOrEqual(ot(asIs))
    for (const s of drafts.subjects) {
      const only = toBundle(doc, { mode: 'drafts', author, now: '2027-01-01T00:00:00Z', newId, selection: { packageIds: [], subjectIds: [s.id] } })
      expect(only.requirements.length).toBe(s.requirements)
    }
    expect(drafts.packages.every((p) => p.subjectIds.length > 0)).toBe(true)
  })
})

describe('drafts mode keeps package contents', () => {
  it('package lines point to the new draft versions and the result validates', async () => {
    const { buildDemoLibrary } = await import('../../src/demo/demoLibrary')
    const d = buildDemoLibrary()
    const doc = { ...d, header: { fileType: 'backup', libraryId: d.library.id } } as unknown as LibraryDocument
    const b = toBundle(doc, { mode: 'drafts', author, now: '2027-01-01T00:00:00Z', newId })
    const ids = new Set(b.requirementVersions.map((v) => v.id))
    const refs = (n: PackageNode[]): string[] => n.flatMap((x) => (x.kind === 'section' ? refs(x.children) : [x.requirementVersionId]))
    const all = b.packageVersions.flatMap((v) => refs(v.items))
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((r) => ids.has(r))).toBe(true)
  })
})

describe('origin («Opprinnelse»)', () => {
  it('is set on every imported requirement in both modes, and an earlier origin is kept', async () => {
    const { buildDemoLibrary } = await import('../../src/demo/demoLibrary')
    const d = buildDemoLibrary()
    const doc = { ...d, header: { fileType: 'backup', libraryId: d.library.id } } as unknown as LibraryDocument
    for (const mode of ['asIs', 'drafts'] as const) {
      const b = toBundle(doc, { mode, author, now: '2027-01-01T00:00:00Z', newId })
      expect(b.requirements.length).toBeGreaterThan(0)
      for (const r of b.requirements) expect(r.origin).toMatchObject({ libraryId: d.library.id, libraryName: d.library.name, importedAt: '2027-01-01T00:00:00Z' })
    }
    const earlier = { libraryId: '0d0c0000-0000-4000-8000-0000000000aa', libraryName: 'Statsbygg', importedAt: '2026-06-01T00:00:00Z' }
    const chained = { ...doc, requirements: doc.requirements.map((r) => ({ ...r, origin: earlier })) } as LibraryDocument
    for (const mode of ['asIs', 'drafts'] as const) {
      const b = toBundle(chained, { mode, author, now: '2027-01-01T00:00:00Z', newId })
      expect(b.requirements.every((r) => r.origin === earlier || JSON.stringify(r.origin) === JSON.stringify(earlier))).toBe(true)
    }
  })
})
