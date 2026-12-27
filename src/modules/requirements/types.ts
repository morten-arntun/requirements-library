import type { Author } from '../../core/models'
import { newId as defaultNewId, nowUtc } from '../../core/time'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { ChangeSet } from '../../storage/repository'

/**
 * Result of a domain operation. On success, `changes` is a ChangeSet to pass to
 * useLibrary().apply(). On failure, `issues` use i18n keys (req.error.*) as codes,
 * so issueMessageKey(code) returns them unchanged.
 */
export type OpResult<T = object> = ({ ok: true; changes: ChangeSet } & T) | { ok: false; issues: ValidationIssue[] }

/** Time, author and ID source for one operation. Inject fixed values in tests. */
export interface OpContext {
  now: string
  author?: Author
  newId: () => string
}

export function context(partial: Partial<OpContext> = {}): OpContext {
  return { now: partial.now ?? nowUtc(), author: partial.author, newId: partial.newId ?? defaultNewId }
}

export function fail(code: string, path = '/', params: Record<string, unknown> = {}): { ok: false; issues: ValidationIssue[] } {
  return { ok: false, issues: [{ path, code, params, severity: 'error' }] }
}

export function failMany(issues: ValidationIssue[]): { ok: false; issues: ValidationIssue[] } {
  return { ok: false, issues }
}
