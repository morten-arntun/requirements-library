import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import type { Options } from 'ajv'

/** Shared Ajv configuration. Validation never mutates data. */
export function createAjv(extra: Options = {}) {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictRequired: false,
    removeAdditional: false,
    useDefaults: false,
    coerceTypes: false,
    ...extra,
  })
  addFormats(ajv, ['uuid', 'date-time'])
  return ajv
}
