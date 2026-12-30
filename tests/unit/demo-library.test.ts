import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { buildDemoLibrary } from '../../src/dev/demoLibrary'
import { exportBackup } from '../../src/import-export/exportJson'
import { planImport } from '../../src/import-export/importJson'
import { config } from '../../src/config.generated'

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
    expect(d.requirements.length).toBe(9)
    expect(d.requirementVersions.some(v => v.status === 'draft')).toBe(true)
    expect(d.requirementVersions.some(v => v.contentBlocks?.some(b => b.type === 'table'))).toBe(true)
    expect(d.requirementVersions.some(v => v.contentBlocks?.some(b => b.type === 'illustration'))).toBe(true)
    expect(d.requirements.some(r => r.lifecycle?.length)).toBe(true)
    expect(d.packageVersions.some(p => p.status === 'published')).toBe(true)
    expect(d.projectBaselines?.length).toBe(1)
  })
})
