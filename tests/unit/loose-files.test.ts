import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { buildDemoLibrary } from '../../src/demo/demoLibrary'
import { planImportFiles } from '../../src/import-export/importJson'
import { exportSubjectSet } from '../../src/import-export/subjectSet'

/** Subject and package files without manifest.json (e.g. copied out of a data repository). */
const demo = buildDemoLibrary()
const files = async () => (await exportSubjectSet(demo, { createdAt: '2026-12-31T12:00:00Z' })).filter((f) => f.path !== 'manifest.json')
const asFile = (f: { path: string; text: string }) => new File([f.text], f.path.split('/').at(-1)!, { type: 'application/json' })
const opts = { validator: ajvValidator }
const codes = (p: { issues: { code: string }[] }) => p.issues.map((i) => i.code)

describe('subject and package files without manifest', () => {
  it('one subject file imports its requirements', async () => {
    const subject = (await files()).find((f) => !f.path.startsWith('packages/'))!
    const plan = await planImportFiles([asFile(subject)], opts)
    expect(codes(plan)).toEqual([])
    expect(plan.result!.requirements.length).toBeGreaterThan(0)
    expect(plan.warnings.map((w) => w.code)).toContain('set.looseFiles')
  })
  it('one package file alone stops with a clear message when its requirements are missing', async () => {
    const pkg = (await files()).find((f) => f.path.startsWith('packages/'))!
    const plan = await planImportFiles([asFile(pkg)], opts)
    expect(codes(plan)).toContain('set.missingRequirements')
  })
  it('a package file alone is fine when the library already has its requirements', async () => {
    const pkg = (await files()).find((f) => f.path.startsWith('packages/'))!
    const plan = await planImportFiles([asFile(pkg)], { ...opts, existing: demo })
    expect(codes(plan)).toEqual([])
  })
  it('all files chosen together equal the whole library (without projects)', async () => {
    const plan = await planImportFiles((await files()).map(asFile), opts)
    expect(codes(plan)).toEqual([])
    expect(plan.result!.requirements.length).toBe(demo.requirements.length)
    expect(plan.result!.packages.length).toBe(demo.packages.length)
  })
})
