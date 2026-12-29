import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { exportBackup } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import {
  exportProjectFile,
  ProjectExportError,
  projectFileData,
  projectFileName,
  verifyProjectFile,
} from '../../src/import-export/projectFile'
import { libraryFrom, readRaw } from './helpers/fixtures'
import { BASELINE_1, BASELINE_2, GEN, OTS1, OTS2, PROJECT, TENDER, TENDER_V1, withProject } from './helpers/projects'

const data = () => withProject(libraryFrom('valid/backup-large.json'))
const createdAt = '2026-11-03T09:00:00Z'

describe('exportProjectFile', () => {
  it.each(['1.1', '1.2'])('opens the original %s project with its original integrity evidence', async version => {
    const original = readRaw('legacy-' + version + '/P-2027-baseline-1.json')
    const result = await verifyProjectFile(original)
    expect(result).toMatchObject({ valid: true, hashOk: true, document: JSON.parse(original) })
  })
  it('pins table content, role and references and verifies them without library access', async () => {
    const d = data()
    const pinned = projectFileData(d, PROJECT, BASELINE_1).requirementVersions[0]
    const v = d.requirementVersions.find(item => item.id === pinned.id)!
    const id = '7da88100-5750-4e91-8096-58885cb1a721'
    v.contentBlocks = [{ id, type: 'table', title: 'Limits', role: 'normative', rows: [['001.20']] }]
    v.blockReferences = [{ blockId: id, offset: 0 }]
    const text = await exportProjectFile(d, PROJECT, BASELINE_1, { createdAt })
    ;(v.contentBlocks[0] as { rows: string[][] }).rows[0][0] = 'changed'
    expect(await verifyProjectFile(text)).toMatchObject({ valid: true, hashOk: true })
    expect(text).toContain('001.20')
    expect(text).toContain('"blockId"')
    expect((await verifyProjectFile(text.replace('"normative"', '"informative"'))).hashOk).toBe(false)
  })
  it('pins verification to the selected revision and includes it in the integrity check', async () => {
    const d = data()
    const pinned = projectFileData(d, PROJECT, BASELINE_1).requirementVersions[0]
    d.requirementVersions.find(v => v.id === pinned.id)!.verificationMethod = 'document_review'
    const text = await exportProjectFile(d, PROJECT, BASELINE_1, { createdAt })
    expect((await verifyProjectFile(text)).hashOk).toBe(true)
    const doc = JSON.parse(text)
    expect(doc.requirementVersions.find((v: {id: string}) => v.id === pinned.id).verificationMethod).toBe('document_review')
    expect((await verifyProjectFile(text.replace('"document_review"', '"analysis"'))).hashOk).toBe(false)
  })
  it('matches the project file fixture byte for byte', async () => {
    expect(await exportProjectFile(data(), PROJECT, BASELINE_1, { createdAt })).toBe(readRaw('project/P-2027-baseline-1.json'))
  })
  it('contains only the referenced data', async () => {
    const doc = JSON.parse(await exportProjectFile(data(), PROJECT, BASELINE_1, { createdAt }))
    expect(doc.header).toMatchObject({ fileType: 'project', readOnly: true, title: 'P-2027 New school', redacted: false })
    expect(doc.header.contentHash).toMatch(/^sha256:[0-9a-f]{64}$/)
    expect(doc.relations).toBeUndefined()
    expect(doc.library.description).toBeUndefined()
    expect(doc.projects.map((p: { id: string }) => p.id)).toEqual([PROJECT])
    expect(doc.projectBaselines.map((b: { id: string }) => b.id)).toEqual([BASELINE_1])
    expect(doc.packages.map((p: { id: string }) => p.id)).toEqual([TENDER])
    expect(doc.packageVersions.map((p: { id: string }) => p.id)).toEqual([TENDER_V1])
    expect(doc.requirements.map((r: { id: string }) => r.id).sort()).toEqual([GEN, OTS1, OTS2].sort())
    // Only versions referenced by the baseline or its package version, no drafts
    expect(doc.requirementVersions.every((v: { status: string }) => v.status === 'published')).toBe(true)
    expect(doc.requirementVersions).toHaveLength(3)
    // Categories: used ones and their parents only
    const all = data().categories.length
    expect(doc.categories.length).toBeGreaterThan(0)
    expect(doc.categories.length).toBeLessThanOrEqual(all)
    const catIds = new Set(doc.categories.map((c: { id: string }) => c.id))
    for (const c of doc.categories) if (c.parentId) expect(catIds.has(c.parentId)).toBe(true)
    expect(ajvValidator.validateDocument(doc).issues).toEqual([])
  })
  it('includes earlier published baselines only with includeHistory', () => {
    const d = data()
    // Publish baseline 2 so there are two published baselines
    const b2 = d.projectBaselines.find((b) => b.id === BASELINE_2)!
    Object.assign(b2, { status: 'published', revisionComment: 'Rev 2', publishedAt: '2026-11-03T09:00:00Z', lastChange: '2026-11-03T09:00:00Z' })
    b2.items[0] = { ...b2.items[0], decision: 'reject', comment: 'Keep v1', author: { title: 'PM' }, decidedAt: '2026-11-03T08:30:00Z' }
    expect(projectFileData(d, PROJECT, BASELINE_2).projectBaselines.map((b) => b.versionNumber)).toEqual([2])
    expect(projectFileData(d, PROJECT, BASELINE_2, true).projectBaselines.map((b) => b.versionNumber)).toEqual([1, 2])
    expect(projectFileData(d, PROJECT, BASELINE_1, true).projectBaselines.map((b) => b.versionNumber)).toEqual([1])
  })
  it('refuses drafts and unknown baselines', async () => {
    await expect(exportProjectFile(data(), PROJECT, BASELINE_2)).rejects.toMatchObject({ code: 'export.baselineNotPublished' })
    await expect(exportProjectFile(data(), PROJECT, 'nope')).rejects.toBeInstanceOf(ProjectExportError)
    await expect(exportProjectFile(data(), 'nope', BASELINE_1)).rejects.toMatchObject({ code: 'export.projectNotFound' })
  })
  it('anonymises baseline, decision and deviation authors when asked', async () => {
    const doc = JSON.parse(await exportProjectFile(data(), PROJECT, BASELINE_1, { createdAt, anonymiseAuthor: true }))
    expect(doc.header).toMatchObject({ redacted: true, redactedFields: ['author.name'] })
    expect(JSON.stringify(doc)).not.toContain('Per Prosjekt')
    expect((await verifyProjectFile(JSON.stringify(doc, null, 2))).hashOk).toBe(true)
  })
})

describe('verifyProjectFile', () => {
  it('verifies the hash of an untouched file', async () => {
    const text = readRaw('project/P-2027-baseline-1.json')
    const r = await verifyProjectFile(text)
    expect(r).toMatchObject({ valid: true, hashOk: true, issues: [] })
    expect(r.document!.projectBaselines[0].id).toBe(BASELINE_1)
  })
  it('the hash does not depend on formatting or key order', async () => {
    const doc = JSON.parse(readRaw('project/P-2027-baseline-1.json'))
    expect((await verifyProjectFile(JSON.stringify(doc))).hashOk).toBe(true)
  })
  it('detects tampering', async () => {
    const text = readRaw('project/P-2027-baseline-1.json')
    const doc = JSON.parse(text)
    doc.projectBaselines[0].entries[2].deviation.text = 'Firewall logs are kept for 7 days.'
    const r = await verifyProjectFile(JSON.stringify(doc, null, 2))
    expect(r).toMatchObject({ valid: true, hashOk: false })
    const forged = JSON.parse(text)
    forged.header.contentHash = 'sha256:' + '0'.repeat(64)
    expect((await verifyProjectFile(JSON.stringify(forged))).hashOk).toBe(false)
  })
  it('rejects non-project files, invalid JSON and schema errors', async () => {
    expect((await verifyProjectFile(readRaw('valid/backup-full.json'))).issues[0].code).toBe('import.notProjectFile')
    expect((await verifyProjectFile('{')).issues[0].code).toBe('import.invalidJson')
    const r = await verifyProjectFile(readRaw('invalid/project-without-contentHash.json'))
    expect(r.valid).toBe(false)
    expect(r.issues.some((i) => i.path === '/header/contentHash')).toBe(true)
  })
})

describe('project files and import', () => {
  it('import refuses a project file', () => {
    const p = planImport(readRaw('project/P-2027-baseline-1.json'), { validator: ajvValidator })
    expect(p.ok).toBe(false)
    expect(p.issues.map((i) => i.code)).toEqual(['import.projectFile'])
  })
  it('a backup with projects round-trips and conflicts on a changed published baseline', () => {
    const raw = readRaw('valid/backup-projects.json')
    const first = planImport(raw, { validator: ajvValidator })
    expect(first.ok).toBe(true)
    expect(exportBackup(first.result!, { createdAt })).toBe(raw)
    const existing = structuredClone(first.result!)
    existing.projectBaselines[0].revisionComment = 'Different'
    const p = planImport(raw, { validator: ajvValidator, existing })
    expect(p.issues.map((i) => i.code)).toContain('import.publishedBaselineChanged')
  })
  it('file name is <code>-baseline-<n>-YYYY-MM-DD.json', () => {
    expect(projectFileName('P-2027', 3, '2026-12-28T23:30:00Z')).toBe('P-2027-baseline-3-2026-12-28.json')
    expect(projectFileName('P_1', 1, new Date('2026-01-02T00:00:00Z'))).toBe('P_1-baseline-1-2026-01-02.json')
  })
})
