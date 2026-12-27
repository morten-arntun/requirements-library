import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '../../src/i18n/en'
import { nbNO } from '../../src/i18n/nb-NO'
import { issueMessageKey } from '../../src/core/validation/issues'

const root = join(import.meta.dirname, '..', '..')
const files = [
  'src/core/validation/validateReferences.ts',
  'src/core/validation/validateHistory.ts',
  'src/core/validation/validateImport.ts',
  'src/import-export/importJson.ts',
]
const codes = new Set(files.flatMap((f) => [...readFileSync(join(root, f), 'utf8').matchAll(/'((?:domain|import|export)\.[A-Za-z]+)'/g)].map((m) => m[1])))

describe('every produced issue code has a message in en and nb-NO', () => {
  it('found codes', () => expect(codes.size).toBeGreaterThan(40))
  for (const c of codes) {
    it(c, () => {
      const key = issueMessageKey(c)
      expect(en).toHaveProperty([key])
      expect(nbNO).toHaveProperty([key])
    })
  }
})
