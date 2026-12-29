import { describe, expect, it } from 'vitest'
import { parseHash, routeHref } from '../../../src/ui/routing'

describe('hash routing', () => {
  it('parses known views', () => {
    expect(parseHash('')).toEqual({ view: 'library' })
    expect(parseHash('#/')).toEqual({ view: 'library' })
    expect(parseHash('#/library')).toEqual({ view: 'library' })
    expect(parseHash('#/packages/')).toEqual({ view: 'packages' })
    expect(parseHash('#/import-export')).toEqual({ view: 'import-export' })
    expect(parseHash('#/settings')).toEqual({ view: 'settings' })
    expect(parseHash('#/requirement')).toEqual({ view: 'requirement' })
  })
  it('round-trips requirement ids', () => {
    const id = 'f3b2c1d0-0000-4000-8000-000000000001'
    expect(parseHash(routeHref({ view: 'requirement', id }))).toEqual({ view: 'requirement', id })
    expect(parseHash(routeHref({ view: 'requirement', id: 'a b/c' }))).toEqual({ view: 'requirement', id: 'a b/c' })
  })
  it('returns not-found for unknown paths', () => {
    expect(parseHash('#/unknown')).toEqual({ view: 'not-found', path: 'unknown' })
    expect(parseHash('#/settings/extra')).toEqual({ view: 'not-found', path: 'settings/extra' })
  })
})

describe('package document route', () => {
  it('parses and builds #/package/<code>/document/<n>', () => {
    expect(parseHash('#/package/BMS-INSTALL/document/2')).toEqual({ view: 'packages', id: 'BMS-INSTALL', document: 2 })
    expect(routeHref({ view: 'packages', id: 'BMS-INSTALL', document: 2 })).toBe('#/package/BMS-INSTALL/document/2')
    expect(parseHash('#/package/BMS-INSTALL/document/0').view).toBe('not-found')
    expect(parseHash('#/package/BMS-INSTALL/extra').view).toBe('not-found')
  })
})
