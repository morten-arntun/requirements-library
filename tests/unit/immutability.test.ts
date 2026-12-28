import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { LibraryData } from '../../src/core/models'
import { validateImmutability } from '../../src/core/validation/validateImmutability'

const doc = JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures/valid/backup-full.json'), 'utf8'))
const { schemaVersion: _s, header: _h, ...data } = doc as LibraryData & { schemaVersion: string; header: unknown }
const codes = (b: LibraryData, a: LibraryData) => validateImmutability(b, a).map((i) => i.code)

describe('validateImmutability', () => {
  const pub = data.requirementVersions.find((v) => v.status === 'published')!
  const draft = data.requirementVersions.find((v) => v.status === 'draft')!
  const locked = data.packageVersions.find((v) => v.status === 'published')!
  it('allows editing drafts', () => {
    expect(codes(data, applyChangeSet(data, { upsert: { requirementVersions: [{ ...draft, text: 'changed' }] } }))).toEqual([])
  })
  it('rejects editing or deleting a published version', () => {
    expect(codes(data, applyChangeSet(data, { upsert: { requirementVersions: [{ ...pub, text: 'changed' }] } }))).toContain('domain.historyChanged')
    expect(codes(data, applyChangeSet(data, { delete: { requirementVersions: [pub.id] } }))).toContain('domain.historyDeleted')
  })
  it('rejects editing a published package version', () => {
    expect(codes(data, applyChangeSet(data, { upsert: { packageVersions: [{ ...locked, items: [] }] } }))).toContain('domain.historyChanged')
  })
  it('rejects code changes and lifecycle rewrites, allows appending lifecycle events', () => {
    const r = data.requirements.find((x) => x.lifecycle?.length)!
    expect(codes(data, applyChangeSet(data, { upsert: { requirements: [{ ...r, code: 'NFK-SD-0099' }] } }))).toContain('domain.codeChanged')
    expect(codes(data, applyChangeSet(data, { upsert: { requirements: [{ ...r, lifecycle: [] }] } }))).toContain('domain.lifecycleChanged')
    const ev = { status: 'active' as const, comment: 'Back', author: { title: 'BMS engineer' }, at: '2026-12-27T19:00:00Z' }
    expect(codes(data, applyChangeSet(data, { upsert: { requirements: [{ ...r, lifecycle: [...r.lifecycle!, ev] }] } }))).toEqual([])
  })
})
