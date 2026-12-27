import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '../../src/i18n/en'
import { nbNO } from '../../src/i18n/nb-NO'
import { getInitialLanguage, translate } from '../../src/i18n'
import { config } from '../../src/config.generated'

describe('language packs', () => {
  it('nb-NO has exactly the same keys as en', () => {
    expect(Object.keys(nbNO).sort()).toEqual(Object.keys(en).sort())
  })
  it('no empty strings', () => {
    for (const pack of [en, nbNO]) for (const v of Object.values(pack)) expect(v.trim()).not.toBe('')
  })
  it('placeholders match between packs', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(ph(nbNO[k])).toEqual(ph(en[k]))
  })
  it('translates and substitutes params', () => {
    expect(translate('nb-NO', 'obligation.shall')).toBe('Skal')
    expect(translate('en', 'validation.schema.required', { property: 'title' })).toBe('Missing required field "title"')
  })
  it('falls back to the key for unknown messages', () => {
    expect(translate('nb-NO', 'does.not.exist')).toBe('does.not.exist')
  })
  it('defaults to config.defaultLanguage and respects a stored choice', () => {
    expect(getInitialLanguage({ getItem: () => null })).toBe(config.defaultLanguage)
    expect(getInitialLanguage({ getItem: () => 'en' })).toBe('en')
    expect(getInitialLanguage({ getItem: () => 'xx' })).toBe(config.defaultLanguage)
  })
})

describe('config.md', () => {
  it('the generated config equals the JSON block in config.md (regenerated on every build)', () => {
    const md = readFileSync(join(import.meta.dirname, '..', '..', 'config.md'), 'utf8')
    const block = /```json\n([\s\S]*?)\n```/.exec(md)![1]
    expect(config).toEqual(JSON.parse(block))
  })
  it('defaults to Norwegian with English available', () => {
    expect(config.defaultLanguage).toBe('nb-NO')
    expect(config.availableLanguages).toContain('en')
  })
})
