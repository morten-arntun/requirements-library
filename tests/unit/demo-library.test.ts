import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { buildDemoLibrary } from '../../src/demo/demoLibrary'
import { exportBackup } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { config } from '../../src/config.generated'
import { detectChangesFor, latestPublishedBaseline } from '../../src/modules/projects'

describe('demo library', () => {
  it('is a valid complete backup in the current format', () => {
    const data = buildDemoLibrary()
    const plan = planImport(new TextEncoder().encode(exportBackup(data, { createdAt: '2026-12-30T08:00:00Z' })), { validator: ajvValidator, config })
    expect(plan.issues).toEqual([])
    expect(plan.ok).toBe(true)
  })
  it('covers the main states', () => {
    const d = buildDemoLibrary()
    expect(d.library.prefix).toBe('DEMO')
    expect(d.categories.length).toBe(3)
    expect(d.requirements.length).toBe(28)
    expect(d.requirementVersions.some((v) => v.status === 'draft')).toBe(true)
    expect(d.requirementVersions.some((v) => v.contentBlocks?.some((b) => b.type === 'table'))).toBe(true)
    expect(d.requirementVersions.some((v) => v.contentBlocks?.some((b) => b.type === 'illustration'))).toBe(true)
    expect(d.requirements.some((r) => r.lifecycle?.length)).toBe(true)
    expect(d.packageVersions.some((p) => p.status === 'published')).toBe(true)
    expect(d.packages.map((p) => p.code).sort()).toEqual(['DEMO-AK', 'DEMO-OT', 'DEMO-PAKKE', 'DEMO-SD-BERGEN', 'DEMO-SD-STATSBYGG'])
    expect(d.projects?.map((p) => p.code).sort()).toEqual(['DEMO-P-001', 'DEMO-P-002', 'DEMO-P-003'])
  })
  it('has quoted requirements with sources, and projects in different states', () => {
    const d = buildDemoLibrary()
    const sources = d.requirementVersions.map((v) => v.sourceReference ?? '')
    expect(sources.some((s) => s.startsWith('Statsbygg PA 5602'))).toBe(true)
    expect(sources.some((s) => s.startsWith('Statsbygg PA 5601'))).toBe(true)
    expect(sources.some((s) => s.startsWith('Bergen kommune'))).toBe(true)
    const project = (code: string) => d.projects!.find((p) => p.code === code)!
    const baselines = (code: string) => d.projectBaselines!.filter((b) => b.projectId === project(code).id)
    // DEMO-P-002: the library changed after it was taken into use
    const p2 = latestPublishedBaseline(d, project('DEMO-P-002').id)!
    expect(detectChangesFor(d, p2).length).toBeGreaterThan(0)
    // DEMO-P-003: baseline 2 with a deviation
    expect(baselines('DEMO-P-003').map((b) => b.status)).toEqual(['published', 'published'])
    expect(latestPublishedBaseline(d, project('DEMO-P-003').id)!.entries.some((e) => e.deviation)).toBe(true)
    // DEMO-P-001: a requirement in two packages
    expect(latestPublishedBaseline(d, project('DEMO-P-001').id)!.entries.some((e) => e.sourcePackageVersionIds.length > 1)).toBe(true)
  })
})
