/**
 * The single enforcement point for in-app writes (used by LibraryProvider.apply()).
 *
 * A ChangeSet is applied in memory and the result must pass, in this order:
 * 1. History immutability against the current data (validateImmutability):
 *    published requirement versions, locked package versions, assigned codes,
 *    lifecycle events and sequence numbers.
 * 2. JSON Schema Draft 2020-12 on the result, wrapped as a complete backup document,
 *    so the working store always holds data that can be exported and re-imported.
 * 3. All domain checks (validateDomain) on the result.
 *
 * Pure: nothing is written. Only errors are returned; warnings do not block writes.
 */
import { applyChangeSet } from '../changeset'
import { GENERATOR, SCHEMA_VERSION, type AppConfig, type LibraryData, type LibraryDocument } from '../models'
import type { ChangeSet } from '../../storage/repository'
import { error } from './issues'
import type { SchemaValidator, ValidationIssue } from './schemaValidator'
import { validateDomain } from './validateDomain'
import { validateImmutability } from './validateImmutability'

export type ChangeValidationResult = { ok: true; next: LibraryData } | { ok: false; issues: ValidationIssue[] }

const EMPTY = { categories: [], requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [] }

/** Wrap library data as a complete backup document for schema validation. */
export function asBackupDocument(data: LibraryData): LibraryDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    header: {
      fileType: 'backup',
      createdAt: data.library.lastChange,
      generator: { ...GENERATOR },
      libraryId: data.library.id,
      title: data.library.name,
      redacted: false,
    },
    ...data,
  }
}

export function validateChange(
  before: LibraryData | undefined,
  changes: ChangeSet,
  validator: SchemaValidator,
  cfg?: AppConfig,
): ChangeValidationResult {
  if (!before && !changes.library) return { ok: false, issues: [error('/', 'req.error.noLibrary')] }
  const base: LibraryData = before ?? { library: changes.library!, ...EMPTY }
  const next = applyChangeSet(base, changes)

  const history = before ? validateImmutability(before, next) : []
  if (history.length) return { ok: false, issues: history }

  const schema = validator.validateDocument(asBackupDocument(next))
  if (!schema.valid) return { ok: false, issues: schema.issues.length ? schema.issues : [error('/', 'schema.unknown')] }

  // Only errors introduced by this change block it. Errors that already existed
  // (e.g. duplicates from older data) must not prevent the user from repairing them.
  const errors = validateDomain(next, cfg).filter((i) => i.severity === 'error')
  if (!errors.length || !before) return errors.length ? { ok: false, issues: errors } : { ok: true, next }
  const existing = new Map<string, number>()
  for (const i of validateDomain(before, cfg)) if (i.severity === 'error') existing.set(issueKey(i), (existing.get(issueKey(i)) ?? 0) + 1)
  const introduced = errors.filter((i) => {
    const k = issueKey(i)
    const left = existing.get(k) ?? 0
    if (left > 0) {
      existing.set(k, left - 1)
      return false
    }
    return true
  })
  return introduced.length ? { ok: false, issues: introduced } : { ok: true, next }
}

/** Identity of an issue independent of array positions (which shift when objects are added or removed). */
function issueKey(i: { code: string; params: Record<string, unknown> }): string {
  const params = Object.keys(i.params)
    .filter((k) => k !== 'index' && k !== 'path' && k !== 'firstPath')
    .sort()
    .map((k) => `${k}=${JSON.stringify(i.params[k])}`)
  return `${i.code}|${params.join('&')}`
}
