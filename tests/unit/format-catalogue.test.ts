import { describe, expect, it } from 'vitest'
import { FORMAT_CATALOGUE, formatHistory, upgradeEntries, upgradePath } from '../../src/import-export/formatCatalogue'
import { SUPPORTED_FORMATS } from '../../src/import-export/migrate'
import { en } from '../../src/i18n/en'
import { nbNO } from '../../src/i18n/nb-NO'

describe('format catalogue', () => {
  it('has exactly one entry for every transition target, in transition order', () => {
    expect(FORMAT_CATALOGUE.map(e => e.version)).toEqual(SUPPORTED_FORMATS.slice(1))
  })
  it('is localised in every language', () => {
    for (const e of FORMAT_CATALOGUE) for (const k of [e.title, e.features, e.format, e.data, e.review].filter(Boolean)) {
      expect((en as Record<string, string>)[k!]).toBeTruthy()
      expect((nbNO as Record<string, string>)[k!]).toBeTruthy()
    }
  })
  it('lists every target after the source once, newest first, without the source notes', () => {
    expect(upgradeEntries('1.1').map(e => e.version)).toEqual(['1.6', '1.5', '1.4', '1.3', '1.2'])
    expect(upgradeEntries('1.0').map(e => e.version)).toEqual(['1.6', '1.5', '1.4', '1.3', '1.2', '1.1'])
    expect(upgradeEntries('1.6')).toEqual([])
    expect(upgradeEntries('9.9')).toEqual([])
  })
  it('matches the documented 1.1 → 1.3 example with a hypothetical 1.3 importer', () => {
    const versions = ['1.0', '1.1', '1.2', '1.3']
    expect(upgradeEntries('1.1', versions).map(e => e.version)).toEqual(['1.3', '1.2'])
    expect(upgradePath('1.1', versions)).toEqual(['1.1', '1.2', '1.3'])
  })
  it('uses transition order, not string order (1.10 after 1.9)', () => {
    const versions = ['1.8', '1.9', '1.10']
    const catalogue = versions.slice(1).map(version => ({ ...FORMAT_CATALOGUE[0], version }))
    expect(upgradeEntries('1.8', versions, catalogue).map(e => e.version)).toEqual(['1.10', '1.9'])
  })
  it('fails loudly when a format has no notes', () => {
    expect(() => upgradeEntries('1.0', ['1.0', '1.1', '2.0'])).toThrow(/2\.0/)
  })
  it('gives Settings the full history, newest first', () => {
    expect(formatHistory().map(e => e.version)).toEqual(['1.6', '1.5', '1.4', '1.3', '1.2', '1.1'])
  })
})
