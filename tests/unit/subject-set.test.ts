import { describe, expect, it } from 'vitest'
import { config } from '../../src/config.generated'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { exportBackup } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { combineSubjectSet, exportSubjectSet, slug } from '../../src/import-export/subjectSet'
import { libraryFrom } from './helpers/fixtures'

const createdAt = '2026-12-30T08:00:00Z'
const asMap = (files: { path: string; text: string }[]) => new Map(files.map(f => [f.path, f.text]))

describe('per-subject set', () => {
  const data = libraryFrom('valid/backup-large.json')
  it('names files safely', () => {
    expect(slug('OT-sikkerhet')).toBe('ot-sikkerhet')
    expect(slug('Ærlig Øst Å')).toBe('aerlig-ost-a')
  })
  it('writes a manifest plus one valid file per subject area and package', async () => {
    const files = await exportSubjectSet(data, { createdAt })
    expect(files[0].path).toBe('manifest.json')
    expect(files.filter(f => f.path.startsWith('requirements/')).length).toBe(data.categories.filter(c => !c.parentId).length)
    expect(files.filter(f => f.path.startsWith('packages/')).length).toBe(data.packages.length)
    for (const f of files) expect(ajvValidator.validateDocument(JSON.parse(f.text)).issues).toEqual([])
    expect(await exportSubjectSet(data, { createdAt })).toEqual(files)
  })
  it('combines back to the same library (without projects) and imports cleanly', async () => {
    const r = await combineSubjectSet(asMap(await exportSubjectSet(data, { createdAt })))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const plan = planImport(new TextEncoder().encode(JSON.stringify(r.document)), { validator: ajvValidator, config })
    expect(plan.issues).toEqual([])
    const original = JSON.parse(exportBackup(data, { createdAt }))
    const byId = (xs: { id: string }[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id))
    for (const k of ['categories', 'requirements', 'requirementVersions', 'packages', 'packageVersions', 'relations']) expect(byId(r.document[k] as { id: string }[])).toEqual(byId(original[k]))
  })
  it('detects missing, changed, unlisted and foreign files', async () => {
    const files = asMap(await exportSubjectSet(data, { createdAt }))
    const [first] = [...files.keys()].filter(p => p !== 'manifest.json')
    const changed = new Map(files); changed.set(first, files.get(first)!.replace('"', ' "'))
    expect(await combineSubjectSet(changed)).toMatchObject({ ok: false, issues: [{ code: 'set.checksum' }] })
    const missing = new Map(files); missing.delete(first)
    expect(await combineSubjectSet(missing)).toMatchObject({ ok: false, issues: [{ code: 'set.missingFile' }] })
    const extra = new Map(files); extra.set('requirements/stray.json', '{}')
    expect(await combineSubjectSet(extra)).toMatchObject({ ok: false, issues: [{ code: 'set.unlisted' }] })
    const none = new Map(files); none.delete('manifest.json')
    expect(await combineSubjectSet(none)).toMatchObject({ ok: false, issues: [{ code: 'set.noManifest' }] })
  })
})
