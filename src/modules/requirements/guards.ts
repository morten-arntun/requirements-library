/**
 * History protection for app writes: compares a ChangeSet with the current data.
 * validateDomain checks the result in isolation; these checks catch attempts to
 * change history (docs/data-model.md domain check 10, applied to app edits).
 */
import { applyChangeSet } from '../../core/changeset'
import { GENERATOR, SCHEMA_VERSION, type LibraryData } from '../../core/models'
import { ajvValidator } from '../../core/validation/ajvValidator'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import type { ChangeSet } from '../../storage/repository'
import { fingerprint } from '../../import-export/canonical'

/** Key-order independent equality. */
const same = (a: unknown, b: unknown) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b))
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
  return v
}

const err = (path: string, code: string, params: Record<string, unknown> = {}): ValidationIssue => ({ path, code, params, severity: 'error' })

export function checkHistoryProtection(before: LibraryData | undefined, changes: ChangeSet): ValidationIssue[] {
  if (!before) return []
  const issues: ValidationIssue[] = []

  const versions = new Map(before.requirementVersions.map((v) => [v.id, v]))
  for (const v of changes.upsert?.requirementVersions ?? []) {
    const old = versions.get(v.id)
    if (old?.status === 'published' && fingerprint('requirementVersions', old) !== fingerprint('requirementVersions', v))
      issues.push(err(`/requirementVersions/${v.id}`, 'req.error.publishedImmutable'))
  }
  for (const id of changes.delete?.requirementVersions ?? [])
    if (versions.get(id)?.status === 'published') issues.push(err(`/requirementVersions/${id}`, 'req.error.publishedImmutable'))

  const reqs = new Map(before.requirements.map((r) => [r.id, r]))
  for (const r of changes.upsert?.requirements ?? []) {
    const old = reqs.get(r.id)
    if (!old) continue
    if (old.code !== undefined && old.code !== r.code) issues.push(err(`/requirements/${r.id}/code`, 'req.error.codeImmutable'))
    const oldEvents = old.lifecycle ?? []
    const newEvents = r.lifecycle ?? []
    if (newEvents.length < oldEvents.length || oldEvents.some((e, i) => !same(e, newEvents[i])))
      issues.push(err(`/requirements/${r.id}/lifecycle`, 'req.error.lifecycleImmutable'))
  }
  for (const id of changes.delete?.requirements ?? [])
    if (reqs.get(id)?.code !== undefined) issues.push(err(`/requirements/${id}`, 'req.error.alreadyPublished'))

  const cats = new Map(before.categories.map((c) => [c.id, c]))
  for (const c of changes.upsert?.categories ?? []) {
    const old = cats.get(c.id)
    if (old?.nextSequenceNumber !== undefined && (c.nextSequenceNumber ?? 0) < old.nextSequenceNumber)
      issues.push(err(`/categories/${c.id}/nextSequenceNumber`, 'req.error.sequenceDecreased'))
  }
  return issues
}

/**
 * Everything apply() does not check: history protection and JSON Schema on the
 * resulting data (domain checks run inside apply()). Empty array = safe to apply.
 */
export function precheckChanges(before: LibraryData | undefined, changes: ChangeSet): ValidationIssue[] {
  const history = checkHistoryProtection(before, changes)
  if (history.length) return history
  const base: LibraryData | undefined =
    before ??
    (changes.library
      ? { library: changes.library, categories: [], requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [] }
      : undefined)
  if (!base) return [err('/', 'req.error.noLibrary')]
  const next = applyChangeSet(base, changes)
  const doc = {
    schemaVersion: SCHEMA_VERSION,
    header: { fileType: 'backup', createdAt: next.library.lastChange, generator: GENERATOR, libraryId: next.library.id, title: next.library.name, redacted: false },
    ...next,
  }
  return ajvValidator.validateDocument(doc).issues
}
