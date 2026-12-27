import { describe, expect, it } from 'vitest'
import { formatDate, newId, nowUtc } from '../../src/core/time'

describe('time and ids', () => {
  it('formats UTC with second precision', () => {
    expect(nowUtc(new Date('2026-12-27T19:08:00.123Z'))).toBe('2026-12-27T19:08:00Z')
  })
  it('displays dates as YYYY-MM-DD', () => {
    expect(formatDate('2026-12-27T19:08:00Z')).toBe('2026-12-27')
  })
  it('creates lowercase UUIDs', () => {
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  })
})
