import { describe, expect, it } from 'vitest'
import { config } from '../../src/config.generated'
import type { FigureBlock, LibraryData } from '../../src/core/models'
import { SVG_POLICY_VERSION } from '../../src/core/svg'
import { ajvValidator as validator } from '../../src/core/validation/ajvValidator'
import { exportBackup, exportSharing } from '../../src/import-export/exportJson'
import { FigureExportError } from '../../src/import-export/figures'
import { planImport } from '../../src/import-export/importJson'
import { clone, libraryFrom, toBackupText } from './helpers/fixtures'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const CLEAN = `<svg ${NS} viewBox="0 0 10 10"><rect width="5" height="5"/></svg>`
const SCRIPTED = `<svg ${NS} viewBox="0 0 10 10"><script>fetch('https://evil')</script></svg>`
const MALFORMED = `<svg ${NS}><g></svg>`
const figure = (svg: string, id = '0d0c0000-0000-4000-8000-0000000000f1'): FigureBlock =>
  ({ id, type: 'illustration', format: 'svg', title: 'Prinsippskisse', role: 'informative', content: svg, sanitizationVersion: SVG_POLICY_VERSION })

/** backup-full with a figure on the first published version (and optionally the draft). */
function withFigure(svg: string, target: 'published' | 'draft' = 'published'): LibraryData {
  const d = clone(libraryFrom())
  const v = d.requirementVersions.find((x) => x.status === target)!
  v.contentBlocks = [figure(svg)]
  return d
}
const plan = (text: string, opts: { existing?: LibraryData; restoreQuarantine?: boolean } = {}) =>
  planImport(text, { validator, config, ...opts })
const svgCodes = (p: ReturnType<typeof plan>) => p.issues.filter((i) => i.params.svgPolicy).map((i) => i.code)

describe('figures on ordinary import', () => {
  it('accepts a clean figure and keeps it byte-identical', () => {
    const p = plan(toBackupText(withFigure(CLEAN)))
    expect(p.ok).toBe(true)
    expect(exportBackup(p.result!)).toContain(JSON.stringify(CLEAN).slice(1, -1))
  })

  it('rejects the whole import if any drawing fails, before writing anything', () => {
    const p = plan(toBackupText(withFigure(SCRIPTED)))
    expect(p.ok).toBe(false)
    expect(p.result).toBeUndefined()
    expect(svgCodes(p)).toEqual(['svg.reason.element'])
    // Eligible, but not confirmed: offered as a quarantine, not applied
    expect(p.quarantine).toMatchObject({ accepted: false })
  })

  it("never trusts the file's own policy version", () => {
    const d = withFigure(SCRIPTED)
    ;(d.requirementVersions.find((v) => v.status === 'published')!.contentBlocks![0] as FigureBlock).sanitizationVersion = 'svg-static-99'
    expect(plan(toBackupText(d)).ok).toBe(false)
  })
})

describe('restore quarantine', () => {
  it('restores a failing historical figure only after explicit confirmation', () => {
    const p = plan(toBackupText(withFigure(SCRIPTED)), { restoreQuarantine: true })
    expect(p.ok).toBe(true)
    expect(p.quarantine).toMatchObject({ accepted: true, items: [{ code: 'svg.reason.element' }] })
    // Preserved as inert data, unchanged
    const stored = p.result!.requirementVersions.flatMap((v) => v.contentBlocks ?? []) as FigureBlock[]
    expect(stored[0].content).toBe(SCRIPTED)
  })

  it('does not apply to drafts', () => {
    const p = plan(toBackupText(withFigure(SCRIPTED, 'draft')), { restoreQuarantine: true })
    expect(p.ok).toBe(false)
    expect(p.quarantine).toBeUndefined()
  })

  it('does not apply to malformed XML or limit failures', () => {
    const p = plan(toBackupText(withFigure(MALFORMED)), { restoreQuarantine: true })
    expect(p.ok).toBe(false)
    expect(p.quarantine).toBeUndefined()
    expect(svgCodes(p)).toEqual(['svg.reason.malformed'])
  })

  it('does not apply to sharing or redacted files', () => {
    const text = toBackupText(withFigure(SCRIPTED)).replace('"fileType": "backup"', '"fileType": "sharing"')
    const p = plan(text, { restoreQuarantine: true })
    expect(p.ok).toBe(false)
    expect(p.quarantine).toBeUndefined()
  })

  it('keeps later ordinary imports working and still atomic', () => {
    const restored = plan(toBackupText(withFigure(SCRIPTED)), { restoreQuarantine: true }).result!
    // An unrelated ordinary import into the library that holds the quarantined drawing
    const other = clone(libraryFrom('valid/backup-minimal.json'))
    other.library = restored.library
    const p = plan(toBackupText(other), { existing: restored })
    expect(svgCodes(p)).toEqual([])
    // Re-importing the same file without confirmation is still refused
    expect(plan(toBackupText(withFigure(SCRIPTED)), { existing: restored }).ok).toBe(false)
  })
})

describe('exports', () => {
  it('blocks sharing exports that contain a failing figure; complete backups stay lossless', () => {
    const d = withFigure(SCRIPTED)
    expect(() => exportSharing(d)).toThrow(FigureExportError)
    expect(exportBackup(d)).toContain('<script>')
    expect(() => exportSharing(withFigure(CLEAN))).not.toThrow()
  })
})

describe('project files', () => {
  it('rejects a read-only project file with a failing figure, even with a valid hash', async () => {
    const { exportProjectFile, verifyProjectFile } = await import('../../src/import-export/projectFile')
    const d = clone(libraryFrom('valid/backup-projects.json'))
    const baseline = d.projectBaselines.find((b) => b.status === 'published')!
    const v = d.requirementVersions.find((x) => x.id === baseline.entries[0].requirementVersionId)!
    v.contentBlocks = [figure(CLEAN)]
    const text = await exportProjectFile(d, baseline.projectId, baseline.id)
    expect(await verifyProjectFile(text)).toMatchObject({ valid: true })
    v.contentBlocks = [figure(SCRIPTED)]
    await expect(exportProjectFile(d, baseline.projectId, baseline.id)).rejects.toBeInstanceOf(FigureExportError)
    // A hand-made file with a recomputed hash is still refused
    const { projectContentHash } = await import('../../src/import-export/projectFile')
    const doc = JSON.parse(text)
    doc.requirementVersions.find((x: { id: string }) => x.id === v.id).contentBlocks[0].content = SCRIPTED
    doc.header.contentHash = await projectContentHash(doc)
    expect(await verifyProjectFile(JSON.stringify(doc))).toMatchObject({ valid: false })
  })
})
