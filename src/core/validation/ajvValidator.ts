import type { ErrorObject } from 'ajv'
import { validateDocument } from './generated/validators.js'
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
  validateDocument(data: unknown): SchemaValidationResult {
    const valid = validateDocument(data) as boolean
    const errors = (validateDocument.errors ?? []) as ErrorObject[]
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
