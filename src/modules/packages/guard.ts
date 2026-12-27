/**
 * Immutability guard for locked package versions.
 *
 * validateDomain() only checks the resulting library state; it cannot see that a
 * locked package version was changed. This guard compares a ChangeSet with the
 * current data and rejects any change to, or deletion of, a locked package version.
 * The packages UI runs it before useLibrary().apply().
 */
import { applyChangeSet } from '../../core/changeset'
import type { LibraryData } from '../../core/models'
import { error, hasErrors } from '../../core/validation/issues'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { validateDomain } from '../../core/validation/validateDomain'
import { fingerprint } from '../../import-export/canonical'
import type { ChangeSet } from '../../storage/repository'

export function checkLockedPackageVersions(data: LibraryData, changes: ChangeSet): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const before = new Map(data.packageVersions.map((v) => [v.id, v]))
  for (const next of changes.upsert?.packageVersions ?? []) {
    const prev = before.get(next.id)
    if (prev?.status === 'locked' && fingerprint('packageVersions', prev) !== fingerprint('packageVersions', next))
      issues.push(error(`/packageVersions/${next.id}`, 'pkg.error.lockedImmutable', { versionNumber: prev.versionNumber }))
  }
  for (const id of changes.delete?.packageVersions ?? []) {
    const prev = before.get(id)
    if (prev?.status === 'locked') issues.push(error(`/packageVersions/${id}`, 'pkg.error.lockedImmutable', { versionNumber: prev.versionNumber }))
  }
  return issues
}

/**
 * Same checks as LibraryProvider.apply() plus the locked-version guard, without
 * writing anything. Returns only errors.
 */
export function validatePackageChanges(data: LibraryData, changes: ChangeSet): ValidationIssue[] {
  const guard = checkLockedPackageVersions(data, changes)
  if (guard.length) return guard
  const issues = validateDomain(applyChangeSet(data, changes))
  return hasErrors(issues) ? issues.filter((i) => i.severity === 'error') : []
}
