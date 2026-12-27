import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { createDocumentValidator } from '../../scripts/validate-files'

const fx = join(import.meta.dirname, '..', 'fixtures')
const read = (p: string) => JSON.parse(readFileSync(join(fx, p), 'utf8'))
const validate = createDocumentValidator()

describe('validate-files gives the same result as the app validator', () => {
  for (const dir of ['valid', 'invalid']) {
    for (const f of readdirSync(join(fx, dir))) {
      it(`${dir}/${f}`, () => {
        const app = ajvValidator.validateDocument(read(`${dir}/${f}`))
        const cli = validate(read(`${dir}/${f}`))
        expect(cli.length === 0).toBe(app.valid)
        expect(cli.map((i) => [i.path, i.code])).toEqual(app.issues.map((i) => [i.path, i.code]))
      })
    }
  }
})
