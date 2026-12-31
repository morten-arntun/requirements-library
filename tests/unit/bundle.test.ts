import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { toBundle } from '../../src/import-export/bundle'
import { planImport } from '../../src/import-export/importJson'
import type { LibraryDocument } from '../../src/core/models'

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
