import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyChangeSet, isEmptyChangeSet } from '../../src/core/changeset'
import type { LibraryData } from '../../src/core/models'

const doc = JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures/valid/backup-full.json'), 'utf8'))
const { schemaVersion: _s, header: _h, ...data } = doc as LibraryData & { schemaVersion: string; header: unknown }

describe('applyChangeSet', () => {
  it('upserts, deletes and keeps order by id without mutating input', () => {
    const before = JSON.stringify(data)
    const r = data.relations[0]
    const next = applyChangeSet(data, {
      upsert: { relations: [{ ...r, comment: 'x' }] },
      delete: { packages: [data.packages[0].id] },
    })
    expect(next.relations[0].comment).toBe('x')
    expect(next.packages).toEqual([])
    expect(JSON.stringify(data)).toBe(before)
  })
  it('detects empty change sets', () => {
    expect(isEmptyChangeSet({})).toBe(true)
    expect(isEmptyChangeSet({ upsert: { relations: [] } })).toBe(true)
    expect(isEmptyChangeSet({ delete: { relations: ['a'] } })).toBe(false)
  })
})
