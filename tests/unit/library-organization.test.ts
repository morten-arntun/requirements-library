import { describe, expect, it } from 'vitest'
import { createLibrary, updateLibrary } from '../../src/modules/requirements'
import { applyChangeSet } from '../../src/core/changeset'
import { libraryFrom } from './helpers/fixtures'

const ctx = { now: '2026-12-31T22:00:00Z', newId: () => '3f0c0000-1a2b-4c3d-8e4f-0000000000aa' }

describe('library organisation (1.5)', () => {
  it('is optional on create, trimmed, kept when not passed and removed when empty', () => {
    const r = createLibrary({ name: 'SD-krav', prefix: 'SD', organization: '  Bergen kommune ' }, ctx as never)
    expect(r.ok && r.library.organization).toBe('Bergen kommune')
    const plain = createLibrary({ name: 'SD-krav', prefix: 'SD' }, ctx as never)
    expect(plain.ok && plain.library).not.toHaveProperty('organization')

    const data = libraryFrom('valid/backup-full.json')
    const withOrg = applyChangeSet(
      data,
      (updateLibrary(data, { name: data.library.name, prefix: data.library.prefix, organization: 'Statsbygg' }, ctx as never) as { changes: never }).changes,
    )
    expect(withOrg.library.organization).toBe('Statsbygg')
    const kept = updateLibrary(withOrg, { name: 'Nytt navn', prefix: withOrg.library.prefix }, ctx as never)
    expect(kept.ok && kept.changes.library?.organization).toBe('Statsbygg')
    const removed = updateLibrary(withOrg, { name: 'Nytt navn', prefix: withOrg.library.prefix, organization: '' }, ctx as never)
    expect(removed.ok && removed.changes.library).not.toHaveProperty('organization')
  })
})
