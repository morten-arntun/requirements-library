import type { ErrorObject } from 'ajv'
import { validateDocument, validateDocument10, validateDocument11 } from './generated/validators.js'
import { SCHEMA_VERSION } from '../models'
import type { SchemaValidator, SchemaValidationResult, ValidationIssue } from './schemaValidator'

/** Errors from if/then/oneOf wrappers repeat the real cause; skip them. */
const NOISE = new Set(['if', 'oneOf', 'anyOf', 'allOf'])

function toIssue(e: ErrorObject): ValidationIssue {
  const params = { ...e.params } as Record<string, unknown>
  let path = e.instancePath || ''
  if (e.keyword === 'required') {
    path += '/' + String(params.missingProperty)
    params.property = params.missingProperty
  }
  if (e.keyword === 'unevaluatedProperties') path += '/' + String(params.unevaluatedProperty)
  return { path: path || '/', code: 'schema.' + e.keyword, params, severity: 'error' }
}

/** Ajv implementation using validators precompiled at build time (no eval, CSP-safe). */
export const ajvValidator: SchemaValidator = {
  validateDocument(data: unknown, version: string = SCHEMA_VERSION): SchemaValidationResult {
    const validate = version === SCHEMA_VERSION ? validateDocument : version === '1.1' ? validateDocument11 : version === '1.0' ? validateDocument10 : undefined
    if (!validate) throw new Error('Missing schema validator: ' + version)
    const valid = validate(data) as boolean
    const errors = (validate.errors ?? []) as ErrorObject[]
    const issues = valid ? [] : errors.filter((e) => !NOISE.has(e.keyword)).map(toIssue)
    // Deduplicate identical path+code pairs
    const seen = new Set<string>()
    return {
      valid,
      issues: issues.filter((i) => {
        const k = i.path + '|' + i.code
        if (seen.has(k)) return false
        seen.add(k)
        return true
      }),
    }
  },
}
