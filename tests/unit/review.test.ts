import { describe, expect, it } from 'vitest'
import { reviewQueue } from '../../src/modules/requirements'
import { libraryFrom } from './helpers/fixtures'

describe('review queue', () => {
  const data = libraryFrom('valid/backup-large.json')
  it('lists active drafts that are not withdrawn, new and revisions', () => {
    const q = reviewQueue(data)
    expect(q.length).toBeGreaterThan(0)
    expect(q.every(i => i.draft.status === 'draft')).toBe(true)
    expect(q.some(i => i.isNew) && q.some(i => !i.isNew)).toBe(true)
  })
  it('filters by kind, subject area and source or text', () => {
    expect(reviewQueue(data, { kind: 'new' }).every(i => i.isNew)).toBe(true)
    expect(reviewQueue(data, { kind: 'revision' }).every(i => !i.isNew)).toBe(true)
    const area = reviewQueue(data)[0].requirement.primarySubjectAreaId
    expect(reviewQueue(data, { areaId: area }).every(i => i.requirement.primarySubjectAreaId === area)).toBe(true)
    const word = reviewQueue(data)[0].draft.title.split(' ')[0]
    expect(reviewQueue(data, { query: word.toUpperCase() }).length).toBeGreaterThan(0)
    expect(reviewQueue(data, { query: 'no-such-text-xyz' })).toEqual([])
  })
  it('has a stable order', () => {
    expect(reviewQueue(data).map(i => i.requirement.id)).toEqual(reviewQueue(structuredClone(data)).map(i => i.requirement.id))
  })
})
