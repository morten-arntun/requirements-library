// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { clearRecovery, readRecovery, writeRecovery } from '../../src/ui/requirements/draftRecovery'

beforeEach(() => localStorage.clear())

describe('draft recovery copy', () => {
  const r = { versionId: 'v1', base: '2026-12-30T08:00:00Z', savedAt: '2026-12-30T08:05:00Z', state: { title: 'x' } }
  it('round-trips in the environment namespace', () => {
    expect(writeRecovery(r)).toBe(true)
    expect(localStorage.getItem('reqlib.draftRecovery.v1')).toBeTruthy()
    expect(readRecovery('v1', r.base)).toEqual(r)
  })
  it('drops a copy whose stored draft has changed since', () => {
    writeRecovery(r)
    expect(readRecovery('v1', '2026-12-30T09:00:00Z')).toBeUndefined()
    expect(localStorage.getItem('reqlib.draftRecovery.v1')).toBeNull()
  })
  it('clears and tolerates broken entries and full storage', () => {
    writeRecovery(r)
    clearRecovery('v1')
    expect(readRecovery('v1', r.base)).toBeUndefined()
    localStorage.setItem('reqlib.draftRecovery.v2', '{broken')
    expect(readRecovery('v2', r.base)).toBeUndefined()
    const full = { setItem: () => { throw new Error('QuotaExceeded') } } as unknown as Storage
    expect(writeRecovery(r, full)).toBe(false)
  })
})
