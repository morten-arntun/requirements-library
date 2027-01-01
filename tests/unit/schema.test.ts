import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { createAjv } from '../../scripts/ajv'

const fx = join(import.meta.dirname, '..', 'fixtures')
const read = (p: string) => JSON.parse(readFileSync(join(fx, p), 'utf8'))
const expected: Record<string, string> = read('invalid-expected.json')

describe('document schema: valid fixtures', () => {
  for (const f of readdirSync(join(fx, 'valid'))) {
    it(`accepts ${f}`, () => {
      const res = ajvValidator.validateDocument(read('valid/' + f))
      expect(res.issues).toEqual([])
      expect(res.valid).toBe(true)
    })
  }
})

describe('document schema: invalid fixtures', () => {
  for (const f of readdirSync(join(fx, 'invalid'))) {
    it(`rejects ${f} with a JSON Pointer to the error`, () => {
      const res = ajvValidator.validateDocument(read('invalid/' + f))
      expect(res.valid).toBe(false)
      const paths = res.issues.map((i) => i.path)
      expect(paths.some((p) => p === expected[f] || p.startsWith(expected[f] + '/')), paths.join(', ')).toBe(true)
    })
  }
  it('has an expectation for every invalid fixture', () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(join(fx, 'invalid')).sort())
  })
})

describe('validator does not mutate input', () => {
  it('leaves the document byte-identical', () => {
    const raw = readFileSync(join(fx, 'valid/backup-full.json'), 'utf8')
    const doc = JSON.parse(raw)
    ajvValidator.validateDocument(doc)
    expect(JSON.stringify(doc, null, 2) + '\n').toBe(raw)
  })
})

describe('precompiled validator matches runtime Ajv', () => {
  const ajv = createAjv()
  const dir = join(import.meta.dirname, '..', '..', 'schemas')
  for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (f.endsWith('.schema.json')) ajv.addSchema(JSON.parse(readFileSync(join(dir, f), 'utf8')))
  }
  const legacy = ajv.getSchema('https://reqlib.invalid/schemas/1.0/document.schema.json')!
  for (const f of readdirSync(join(fx, 'legacy-1.0'))) {
    it('legacy-1.0/' + f, () => {
      const doc = read('legacy-1.0/' + f)
      expect(legacy(doc)).toBe(true)
      expect(ajvValidator.validateDocument(doc, '1.0').valid).toBe(true)
    })
  }
  const runtime = ajv.getSchema('https://reqlib.invalid/schemas/1.6/document.schema.json')!
  for (const kind of ['valid', 'invalid']) {
    for (const f of readdirSync(join(fx, kind))) {
      it(`${kind}/${f}`, () => {
        const doc = read(`${kind}/${f}`)
        expect(ajvValidator.validateDocument(doc).valid).toBe(runtime(doc) as boolean)
      })
    }
  }
})

describe.each(['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6'])('schema files %s', (version) => {
  const dir = join(import.meta.dirname, '..', '..', 'schemas', version === '1.6' ? '' : version)
  for (const f of readdirSync(dir).filter(name => name.endsWith('.schema.json'))) {
    it(`${f} declares Draft 2020-12 and a stable $id`, () => {
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      expect(s.$schema).toBe('https://json-schema.org/draft/2020-12/schema')
      expect(s.$id).toBe('https://reqlib.invalid/schemas/' + version + '/' + f)
    })
  }
})

describe('NS 3451 subject prefixes', () => {
  it('accepts digit-only subject prefixes and codes like NFK-360-0001', () => {
    const doc = read('valid/backup-full.json')
    doc.categories[0].subjectPrefix = '3601'
    doc.requirements[0].code = 'NFK-3601-0001'
    doc.requirements[1].code = 'NFK-3601-0002'
    expect(ajvValidator.validateDocument(doc).issues).toEqual([])
  })
  it('still rejects lowercase and too long prefixes', () => {
    for (const p of ['sd', '12345678901', '']) {
      const doc = read('valid/backup-full.json')
      doc.categories[0].subjectPrefix = p
      expect(ajvValidator.validateDocument(doc).valid).toBe(false)
    }
  })
})

describe('package codes', () => {
  it('accept underscores', () => {
    const doc = read('valid/backup-full.json')
    doc.packages[0].code = 'ANBUD_2027-01'
    expect(ajvValidator.validateDocument(doc).issues).toEqual([])
  })
})
